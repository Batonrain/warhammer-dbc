// module/combat/flame-eater.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Пожиратель Пламени» (Странная Неуязвимость, субмутация 8, core стр. 448) —
//  обвязка Foundry. Чистая часть — rules/flame-eater.mjs.
//
//   • startFlameEating — кнопка «🔥 Пожрать пламя» на карточке стрелковой
//     атаки с E Dmg (attack-card.mjs): Реакция, метка Раунда пожирания.
//   • flameEaterIntercept — начало applyDamageToActor: стрелковое E-попадание
//     по Пожирателю или по цели в 3 м от него, не со спины, — втянуто
//     (урона нет), самые мощные Dmg и Pen копятся в метке.
//   • flameEaterTurnStart — начало Хода Пожирателя после Раунда пожирания:
//     выдаётся оружие «Выпущенное пламя»; выпущенное раньше — убирается.
//   • flameEaterFired — выстрел этим оружием: пламя выпущено, метка снята
//     (оружие помечено «Уничтожено» до начала следующего Хода — карточке
//     нужен предмет для броска урона).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { entryWhenOk } from "../rules/mech-when.mjs";
import { summonedBy } from "../rules/summoned-weapon.mjs";
import {
  FLAME_EATER_CAPABILITY, FLAME_EATER_FLAG, FLAME_EATER_SUMMON, FLAME_EATER_RADIUS, FLAME_EATER_FRONT_ARC,
  flameEaterHitEligible, flameEaterAbsorbing, flameEaterStartBlock, flameEaterStart, flameEaterAbsorb,
  flameEaterReady, flameEaterWeapon
} from "../rules/flame-eater.mjs";
import { combatOfActor } from "./actor-combat.mjs";
import { spendReaction } from "./action-economy.mjs";
import { tokenDistance, isFrontArcHit, resolveAttackerToken } from "./facing.mjs";

const NS = "warhammer-dbc";
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const flagOf = actor => actor?.getFlag?.(NS, FLAME_EATER_FLAG) ?? actor?.flags?.[NS]?.[FLAME_EATER_FLAG] ?? null;
const ctxOf = actor => { const c = combatOfActor(actor); return { combatId: c?.started ? c.id : "", round: Number(c?.round) || 0 }; };

/** Мутация, чья запись «Пожиратель Пламени» сейчас действует (источник оружия). */
function grantingItem(actor) {
  for (const item of actor?.items ?? []) {
    const groups = item.getFlag?.(NS, "mechanics") ?? item.flags?.[NS]?.mechanics;
    if (!Array.isArray(groups)) continue;
    if (groups.some(g => g?.operator !== "OR" && (g.entries ?? []).some(e =>
      e?.kind === "capability" && e.capabilityKey === FLAME_EATER_CAPABILITY && entryWhenOk(actor, e, item)))) return item;
  }
  return null;
}

/** Кнопка карточки: Пожиратель тратит Реакцию и пожирает пламя до конца Раунда. */
export async function startFlameEating(actor, attackId = "") {
  const title = `Пожиратель Пламени — ${esc(actor?.name ?? "")}`;
  if (!actor || !hasRuleFlag(actor, FLAME_EATER_CAPABILITY)) {
    return postTestCard(actor, { title, lines: [line("У выбранного персонажа нет «Пожирателя Пламени» (Странная Неуязвимость, 8).")] }, { sound: false });
  }
  const ctx = ctxOf(actor);
  const block = flameEaterStartBlock(flagOf(actor), ctx);
  if (block) return postTestCard(actor, { title, lines: [line(esc(block))] }, { sound: false });
  // Пожирание — не Избегание: доп. Реакция Защитной Стойки сюда не идёт (ревью 04.12 п.8).
  if (!(await spendReaction(actor, { attackId }))) {
    return postTestCard(actor, { title, lines: [line("Нет Реакции — пожирать пламя нечем.")] }, { sound: false });
  }
  await actor.setFlag(NS, FLAME_EATER_FLAG, flameEaterStart(ctx));
  return postTestCard(actor, { title, lines: [
    line(`До конца Раунда ${ctx.round} втягивает все стрелковые атаки с E Dmg по себе и по целям в ${FLAME_EATER_RADIUS} м от себя (кроме атак со спины).`),
    line("Со следующего Хода — «Выпущенное пламя» (Полное действие, Rng 30 м, S, Spray).")
  ] }, { sound: false });
}

/** Токены сцены цели, чьи акторы сейчас пожирают пламя. */
function eatersNear(targetToken) {
  const scene = targetToken?.document?.parent ?? targetToken?.parent;
  const docs = scene?.tokens?.contents ?? [...(scene?.tokens ?? [])];
  const out = [];
  for (const doc of docs) {
    const a = doc?.actor;
    if (!a || !flameEaterAbsorbing(flagOf(a), ctxOf(a))) continue;
    const d = doc.id === (targetToken.document ?? targetToken).id ? 0 : tokenDistance(doc, targetToken);
    if (d != null && d <= FLAME_EATER_RADIUS) out.push({ doc, actor: a, distance: d });
  }
  return out.sort((x, y) => x.distance - y.distance);
}

/**
 * Начало applyDamageToActor: втянул ли Пожиратель это попадание. true — урон не наносится.
 * Нет токенов (геометрии) — только сам Пожиратель как цель.
 */
export async function flameEaterIntercept(actor, damageData = {}) {
  if (!flameEaterHitEligible(damageData) || damageData.isRetaliation) return false;
  const targetToken = actor?.getActiveTokens?.(false, true)?.[0] ?? null;
  let eaters = targetToken ? eatersNear(targetToken) : [];
  if (!targetToken && flameEaterAbsorbing(flagOf(actor), ctxOf(actor))) eaters = [{ doc: null, actor, distance: 0 }];
  if (!eaters.length) return false;
  const attackerToken = await resolveAttackerToken(damageData.attackerUuid).catch(() => null);
  const eater = eaters.find(e => !e.doc?.object || !attackerToken
    || isFrontArcHit(e.doc.object, attackerToken, FLAME_EATER_FRONT_ARC));
  if (!eater) return false;
  const weapon = damageData.weaponUuid ? await fromUuid(damageData.weaponUuid).catch(() => null) : null;
  const formula = String(weapon?.system?.damage || "").trim() || String(Number(damageData.rawDamage) || 0);
  const hit = { formula, subtype: damageData.damageSubtype || "", pen: Number(damageData.penetration) || 0 };
  const next = flameEaterAbsorb(flagOf(eater.actor), hit);
  // Урон применяет не владелец Пожирателя (прикрыл союзника) — запись через ГМа (ревью 04.12 п.2).
  // Записать некому — попадание не втянуто, урон идёт как обычно.
  const { writeToTarget } = await import("./gm-relay.mjs");
  if (!(await writeToTarget(eater.actor, { kind: "flameEaterAbsorb", ...hit }, actor))) return false;
  const who = eater.actor === actor || eater.actor?.id === actor?.id ? "" : ` (летело в ${esc(actor.name)}, ${eater.distance} м)`;
  await postTestCard(eater.actor, { title: `Пожиратель Пламени — ${esc(eater.actor.name)}`, lines: [
    line(`Втянуто попадание «${esc(damageData.weaponName || "оружие")}»${who}: урона нет.`),
    line(`Накоплено: Dmg <b>${esc(next.dmg || "—")}</b>, Pen <b>${Number(next.pen) || 0}</b> (поглощено попаданий: ${next.absorbed}).`)
  ] }, { sound: false });
  return true;
}

/** Запись втянутого попадания в метку Пожирателя (сам или ГМ по gm-relay, операция flameEaterAbsorb). */
export async function performFlameEaterAbsorb(eater, { formula = "", subtype = "", pen = 0 } = {}) {
  const next = flameEaterAbsorb(flagOf(eater), { formula, subtype, pen });
  await eater.setFlag(NS, FLAME_EATER_FLAG, next);
  return next;
}

/** Начало Хода: выпущенное оружие убрать; после Раунда пожирания — выдать «Выпущенное пламя». */
export async function flameEaterTurnStart(actor) {
  if (!actor) return false;
  const mine = [...(actor.items ?? [])].filter(i => summonedBy(i)?.kind === FLAME_EATER_SUMMON);
  const spent = mine.filter(i => i.system?.destroyed);
  if (spent.length) await actor.deleteEmbeddedDocuments("Item", spent.map(i => i.id));
  const flag = flagOf(actor);
  if (!flameEaterReady(flag, ctxOf(actor)) || mine.length > spent.length) return false;
  const source = grantingItem(actor);
  if (!source) return false;
  await actor.createEmbeddedDocuments("Item", [flameEaterWeapon(flag, source)]);
  await postTestCard(actor, { title: `Пожиратель Пламени — ${esc(actor.name)}`, lines: [
    line(`Светится жаром изо рта и глаз: на листе «Выпущенное пламя» — Dmg <b>${esc(flag.dmg)}</b>, Pen <b>${Number(flag.pen) || 0}</b>, Rng 30 м, S, Spray.`),
    line("Выстрел — Полное действие. Пока пламя не выпущено, пожирать снова нельзя.")
  ] }, { sound: false });
  return true;
}

/** Выстрел «Выпущенным пламенем»: пламя выпущено — метка снята, оружие «Уничтожено» до начала Хода. */
export async function flameEaterFired(actor, item) {
  if (!actor || summonedBy(item)?.kind !== FLAME_EATER_SUMMON) return false;
  await item.update({ "system.destroyed": true });
  if (flagOf(actor)) await actor.unsetFlag(NS, FLAME_EATER_FLAG);
  return true;
}
