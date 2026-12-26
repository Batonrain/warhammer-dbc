// module/combat/lorentic-doctrine.mjs
// Доктрина Лорентика (core стр. 373): «раз в Ход за свободное действие потратить до 3
// Энергии, чтобы получить Трейт Unnatural S (+2) или Unnatural A (+2) за каждую до
// начала своего следующего Хода». Кнопка записи kind:"script" на Техночуде зовёт
// useLorenticBoost; Трейты — копии из пака с меткой tempGrant (rules/temp-grant.mjs
// снимает их сам). +I.b×2 к WS/BS/S/A — записи Конструктора самого Техночуда.

import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
export const LORENTIC_FLAG = "lorenticBoost";
export const LORENTIC_MAX_ENERGY = 3;
const TRAIT_IDS = { s: "rSU3EzCeVbGZU8mv", ag: "ok17pN4ZMgFp1JIF" };
const TRAIT_NAMES = { s: "Unnatural Strength / Сверхъестественная Сила", ag: "Unnatural Agility / Сверхъестественная Ловкость" };

/**
 * Проверка выбора (чистая функция): s/ag — сколько Энергии в каждую сторону.
 * @returns {{ok:boolean, reason?:string, total:number}}
 */
export function lorenticBoostPlan({ s = 0, ag = 0, energy = 0, usedThisTurn = false } = {}) {
  s = Math.max(0, Math.trunc(Number(s) || 0));
  ag = Math.max(0, Math.trunc(Number(ag) || 0));
  const total = s + ag;
  if (usedThisTurn) return { ok: false, total, reason: "в этот Ход Доктрина уже усиливала — раз в Ход" };
  if (!total) return { ok: false, total, reason: "не выбрано ни одной Энергии" };
  if (total > LORENTIC_MAX_ENERGY) return { ok: false, total, reason: `не больше ${LORENTIC_MAX_ENERGY} Энергии` };
  if (total > (Number(energy) || 0)) return { ok: false, total, reason: `не хватает Энергии (есть ${Number(energy) || 0})` };
  return { ok: true, total };
}

/**
 * Данные Трейта на срок (чистая функция): рейтинг 2×n, тот же бонус в старом поле,
 * в перенесённом эффекте и в рейтинге (rules/unnatural-characteristic.mjs читает поле).
 */
export function lorenticTraitData(source, charKey, energy, { combat = null, worldTime = 0 } = {}) {
  const data = structuredClone(source);
  delete data._id; delete data._key;
  const rating = 2 * energy;
  for (const e of data.effects ?? []) {
    delete e._id; delete e._key;
    for (const c of e.system?.changes ?? []) c.value = rating;
  }
  data.name = `${TRAIT_NAMES[charKey]} (${rating}) — Доктрина Лорентика`;
  data.system = { ...data.system, rating,
    effects: { ...data.system?.effects, charBonusStat: charKey, charBonusValue: rating } };
  const label = `${TRAIT_NAMES[charKey]} (+${rating}), Доктрина Лорентика`;
  // До начала своего следующего Хода: в бою — тот же Ход следующего Раунда; вне боя — до
  // следующего хода времени мира.
  const tempGrant = combat?.id
    ? { unit: "round", combatId: combat.id, expiresAtRound: (Number(combat.round) || 0) + 1, expiresAtTurn: Number(combat.turn) || 0, label }
    : { unit: "worldTime", expiresAt: (Number(worldTime) || 0) + 1, label };
  data.flags = { ...data.flags, [NS]: { ...data.flags?.[NS], [LORENTIC_FLAG]: true, tempGrant } };
  return data;
}

/** Уже усиливался в этот Ход (метка Трейта несёт Раунд и Ход выдачи). */
function usedThisTurn(actor, combat) {
  if (!combat?.id) return false;
  return [...(actor?.items ?? [])].some(i => {
    const g = i.flags?.[NS]?.[LORENTIC_FLAG] && i.flags?.[NS]?.tempGrant;
    return g && g.combatId === combat.id && g.expiresAtRound === (Number(combat.round) || 0) + 1
      && g.expiresAtTurn === (Number(combat.turn) || 0);
  });
}

/** Кнопка Доктрины: окно «сколько Энергии в S, сколько в A», списание и выдача Трейтов. */
export async function useLorenticBoost(item) {
  const actor = item?.parent;
  if (!actor) return null;
  if (!item.system?.sustained) return ui.notifications.warn("⚠️ Доктрина Лорентика не в Процессах — сначала активируйте её.");
  const energy = Number(actor.system?.energy?.value) || 0;
  const combat = game.combat?.started ? game.combat : null;
  const pick = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Доктрина Лорентика: Энергия в Силу или Ловкость" },
    content: `<p>За каждую Энергию — Unnatural (+2) до начала следующего Хода, всего не больше ${LORENTIC_MAX_ENERGY}. Энергии сейчас: <b>${energy}</b>.</p>
      <div class="form-group"><label>В Силу (S)</label><input type="number" name="s" min="0" max="${LORENTIC_MAX_ENERGY}" step="1" value="0"/></div>
      <div class="form-group"><label>В Ловкость (A)</label><input type="number" name="ag" min="0" max="${LORENTIC_MAX_ENERGY}" step="1" value="0"/></div>`,
    ok: { label: "Потратить", callback: (event, button) => ({ s: button.form.elements.s.value, ag: button.form.elements.ag.value }) },
    rejectClose: false
  });
  if (!pick) return null;
  const s = Math.trunc(Number(pick.s) || 0), ag = Math.trunc(Number(pick.ag) || 0);
  const plan = lorenticBoostPlan({ s, ag, energy, usedThisTurn: usedThisTurn(actor, combat) });
  if (!plan.ok) return ui.notifications.warn(`⚠️ Доктрина Лорентика: ${plan.reason}.`);
  const docs = [];
  for (const [key, n] of [["s", s], ["ag", ag]]) {
    if (!n) continue;
    const src = (await fromUuid(`Compendium.${NS}.traits.Item.${TRAIT_IDS[key]}`).catch(() => null))?.toObject?.();
    if (!src) return ui.notifications.warn("⚠️ Доктрина Лорентика: Трейт Unnatural не найден в компендиуме.");
    docs.push(lorenticTraitData(src, key, n, { combat, worldTime: game.time?.worldTime ?? 0 }));
  }
  await actor.update({ "system.energy.value": energy - plan.total });
  await actor.createEmbeddedDocuments("Item", docs);
  const parts = [s ? `Unnatural S (+${2 * s})` : "", ag ? `Unnatural A (+${2 * ag})` : ""].filter(Boolean).join(", ");
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">Доктрина Лорентика — ${esc(actor.name)}</div>
      <div class="roll-threshold">Потрачено Энергии: ${plan.total}. ${esc(parts)} до начала следующего Хода.</div></div>` });
  return { s, ag };
}
