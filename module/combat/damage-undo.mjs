// module/combat/damage-undo.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Откатить урон (ГМ)» — обвязка с Foundry (Sahara 596-r13, 62-6d8b п.4).
//  Чистая часть и допущения — module/rules/damage-undo.mjs.
//
//    recordDamageUndo(actor, messageId) — снимок цели до первого попадания
//      с карточки атаки (зовёт combat/damage.mjs::applyDamageToActor);
//    postDamageUndoOffer(message) — карточка атаки аннулирована (За Гранью
//      Человека оставил первый результат), а урон по ней уже нанесён:
//      ГМу приходит закрытая карточка с целями и кнопкой «Откатить урон (ГМ)»;
//    postDefenceDamageUndoOffer(actor, attackMessageId, …) — то же после удачной
//      защиты, только по защитившемуся (ответ Сергея 26.12);
//    rollbackDamageFrom(sourceId, card) — кнопка: числа цели возвращаются к
//      снимку, новые эффекты снимаются, раз на карточку.
// ════════════════════════════════════════════════════════════════════════

import {
  DAMAGE_UNDO_FLAG, damageUndoSnapshot, withDamageUndo, damageUndoUpdate, damageUndoPlan,
  effectsSinceSnapshot, damageUndoSummary, damageUndoHasWork
} from "../rules/damage-undo.mjs";
import { runCardOnce } from "./card-once.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";

/** Снимок «до» по карточке (только первый раз на карточку). Ошибка не мешает урону. */
export async function recordDamageUndo(actor, messageId) {
  if (!actor || !messageId || !actor.isOwner) return;
  try {
    const map = actor.getFlag?.(NS, DAMAGE_UNDO_FLAG) ?? {};
    const snap = damageUndoSnapshot(actor.system, {
      effectIds: [...(actor.effects ?? [])].map(e => e.id),
      deceased: !!actor.getFlag?.(NS, "deceased"),
      at: Date.now()
    });
    const next = withDamageUndo(map, messageId, snap);
    if (!next) return;
    const upd = { [`flags.${NS}.${DAMAGE_UNDO_FLAG}.${messageId}`]: snap };
    for (const k of Object.keys(map)) if (!(k in next)) upd[`flags.${NS}.${DAMAGE_UNDO_FLAG}.-=${k}`] = null;
    await actor.update(upd);
  } catch (e) {
    console.warn("Warhammer DBC | Откат урона: снимок не записан:", e);
  }
}

/** Акторы (вкл. несвязанные токены сцен), у которых есть снимок по этой карточке. */
export function damagedActorsFor(messageId) {
  if (!messageId) return [];
  const out = [];
  const seen = new Set();
  const consider = a => {
    if (!a?.uuid || seen.has(a.uuid)) return;
    seen.add(a.uuid);
    if (a.getFlag?.(NS, DAMAGE_UNDO_FLAG)?.[messageId]) out.push(a);
  };
  for (const a of globalThis.game?.actors ?? []) consider(a);
  for (const scene of globalThis.game?.scenes ?? []) {
    for (const t of scene.tokens ?? []) if (!t.actorLink) consider(t.actor);
  }
  return out;
}

/**
 * Закрытая карточка ГМу с кнопкой отката; null — урона по карточке не было.
 * Откат замораживается здесь (флаг карточки damageUndoPlans): кнопка позже
 * применит ровно его — урон других атак и эффекты, появившиеся после этой
 * карточки, не тронет (ревью 30.11).
 */
export async function postDamageUndoOffer(message, { onlyUuid = null, title = "Аннулированная атака уже нанесла урон", note = "" } = {}) {
  const plans = [];
  for (const a of damagedActorsFor(message?.id)) {
    if (onlyUuid && a.uuid !== onlyUuid) continue;
    const snap = a.getFlag(NS, DAMAGE_UNDO_FLAG)[message.id];
    const plan = damageUndoPlan(a.system, snap, effectsSinceSnapshot(a.effects, snap),
      { deceased: !!a.getFlag?.(NS, "deceased") });
    if (damageUndoHasWork(plan)) plans.push({ uuid: a.uuid, name: a.name, ...plan });
  }
  if (!plans.length) return null;
  const lines = plans.map(p => `<div class="roll-threshold"><b>${esc(p.name)}</b>: ${esc(damageUndoSummary(p))}</div>`);
  if (note) lines.push(`<div class="roll-threshold">${esc(note)}</div>`);
  lines.push(`<div class="roll-threshold">Повреждения брони, уровень уже висевших Состояний и Критические Эффекты из таблицы МИ откатывает сам.</div>`);
  lines.push(`<div class="roll-threshold"><button type="button" class="wh-damage-undo-btn" data-source-id="${esc(message.id)}"
    >↩ Откатить урон (МИ)</button></div>`);
  const gms = globalThis.game?.users?.filter?.(u => u.isGM).map(u => u.id) ?? [];
  return postTestCard(null, {
    title,
    lines
  }, { sound: false, whisper: gms, speaker: message.speaker, flags: { [NS]: { damageUndoSource: message.id, damageUndoPlans: plans } } });
}

/**
 * Удачное Уклонение/Парирование сняло попадания, а урон по карточке атаки уже нанесён
 * (ответ Сергея 26.12, 8А): та же закрытая карточка МИ, но откат только защитившегося.
 * Откат возвращает его к состоянию до карточки целиком — при частичной защите МИ
 * наносит оставшиеся попадания заново (подсказка в карточке).
 */
export async function postDefenceDamageUndoOffer(actor, attackMessageId, { negated = 0, total = 0 } = {}) {
  const message = globalThis.game?.messages?.get?.(attackMessageId);
  if (!message || !actor?.uuid) return null;
  const partial = negated < total ? " Остальные попадания после отката нанесите заново." : "";
  // Защиту бросают не сразу: если после урона этой атаки били другие, откат по снимку
  // стёр бы и их урон — тогда без кнопки, МИ возвращает Раны руками (ревью 26.12).
  const map = actor.getFlag?.(NS, DAMAGE_UNDO_FLAG) ?? {};
  const mine = map[attackMessageId];
  if (mine && Object.entries(map).some(([k, s]) => k !== attackMessageId && (Number(s?.at) || 0) > (Number(mine.at) || 0))) {
    return postTestCard(null, { title: "Удачная защита — урон уже нанесён", lines: [
      `<div class="roll-threshold">${esc(actor.name)}: защита сняла ${negated} из ${total}, но после этой атаки по нему наносили урон другие — откат по снимку снял бы и их. Верните Раны и эффекты этой атаки вручную.</div>`
    ] }, { sound: false, whisper: globalThis.game?.users?.filter?.(u => u.isGM).map(u => u.id) ?? [], speaker: message.speaker });
  }
  return postDamageUndoOffer(message, { onlyUuid: actor.uuid, title: "Удачная защита — урон уже нанесён",
    note: `${actor.name}: защита сняла ${negated} из ${total}.${partial}` });
}

/**
 * Кнопка «Откатить урон (ГМ)»: применяет откат, замороженный в карточке.
 * @param {string} sourceId id аннулированной карточки атаки
 * @param {ChatMessage} card карточка с кнопкой (раз на карточку)
 */
export async function rollbackDamageFrom(sourceId, card) {
  if (!globalThis.game?.user?.isGM) { ui.notifications?.warn("Откатить урон может только МИ."); return false; }
  const plans = card?.flags?.[NS]?.damageUndoPlans ?? [];
  return runCardOnce(card, "damageUndone", async () => {
    const done = [];
    for (const p of plans) {
      const doc = await fromUuid(p.uuid).catch(() => null);
      const a = doc?.actor ?? doc;
      // Снимка уже нет — по этой атаке его откатила другая карточка (защита и За Гранью Человека разом).
      if (!a?.getFlag?.(NS, DAMAGE_UNDO_FLAG)?.[sourceId]) continue;
      const upd = damageUndoUpdate(a.system, p) ?? {};
      upd[`flags.${NS}.${DAMAGE_UNDO_FLAG}.-=${sourceId}`] = null;
      // Деревенант (rules/ammo-hit.mjs): откат урона снимает и его запрет лечения — иначе Раны не вернулись бы.
      if (a.getFlag?.(NS, "noWoundRecovery")) upd[`flags.${NS}.-=noWoundRecovery`] = null;
      await a.update(upd, { whAllowHeal: true });
      const ids = (p.effectIds ?? []).filter(id => a.effects?.get?.(id) ?? [...(a.effects ?? [])].some(e => e.id === id));
      if (ids.length) await a.deleteEmbeddedDocuments("ActiveEffect", ids);
      done.push(`<div class="roll-threshold"><b>${esc(a.name)}</b>: ${esc(damageUndoSummary(p))}</div>`);
    }
    if (!done.length) { ui.notifications?.warn("Откатывать нечего: целей нет или урон этой атаки уже откачен другой карточкой."); return false; }
    await postTestCard(null, { title: "↩ Урон аннулированной атаки откачен", lines: done },
      { sound: false, whisper: globalThis.game.users.filter(u => u.isGM).map(u => u.id) });
    return true;
  }, "Урон этой атаки уже откачен.");
}
