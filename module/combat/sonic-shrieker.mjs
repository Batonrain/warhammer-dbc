// module/combat/sonic-shrieker.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Звуковой Крикун (core стр. 267): «требует целого часа на перезарядку после
//  каждого выстрела и в течение 3 Ходов после выстрела персонаж не может
//  говорить». Poor.Q — 4 ч, Good.Q — 10 минут, Best.Q — 3 Хода (Аудит 06.12, пачка 2).
//
//  Выстрел у встроенного оружия один (магазин 1, пак): пустой магазин и есть
//  «после выстрела». Банк секунд на самом оружии (флаг) копят часы Календаря
//  (combat/condition-clock.mjs) и Раунды боя (5 с, hooks.mjs::updateCombat —
//  Раунд worldTime не двигает). Срок вышел — магазин снова полон, банк в 0.
//  Немота — пока магазин пуст и банк меньше 3 Раундов (rules/condition-mirrors.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { isImplantActive } from "../rules/item-gates.mjs";
import { itemHasName } from "../rules/predicates.mjs";

const NS = "warhammer-dbc";
export const SHRIEKER_BANK_FLAG = "shriekerBank";
export const SHRIEKER_RECHARGE = Object.freeze({ poor: 4 * 3600, common: 3600, good: 600, best: 15 });
/** 3 Хода — 3 Раунда по 5 с. */
export const SHRIEKER_MUTE_SECONDS = 15;

/** { implant, weapon } — работающий Крикун и его встроенное оружие, или null. */
function shriekerOf(actor) {
  const items = [...(actor?.items ?? [])];
  const implant = items.find(i => i?.type === "implant" && itemHasName(i, "Sonic Shrieker") && isImplantActive(i));
  const weapon = implant && items.find(i => i?.type === "weapon" && itemHasName(i, "Sonic Shrieker"));
  return weapon ? { implant, weapon } : null;
}

const spent = weapon => (Number(weapon.system?.magazineCur) || 0) < (Number(weapon.system?.magazineMax) || 1);

/** Не может говорить: Крикун выстрелил меньше 3 Ходов назад. */
export function shriekerMuted(actor) {
  const s = shriekerOf(actor);
  return !!s && spent(s.weapon) && (Number(s.weapon.getFlag?.(NS, SHRIEKER_BANK_FLAG)) || 0) < SHRIEKER_MUTE_SECONDS;
}

/** Доложить `seconds` в банк перезарядки; срок вышел — магазин полон. @returns {Promise<boolean>} перезарядился */
export async function shriekerAdvance(actor, seconds) {
  const s = shriekerOf(actor);
  if (!s || !spent(s.weapon) || !(Number(seconds) > 0)) return false;
  const bank = (Number(s.weapon.getFlag?.(NS, SHRIEKER_BANK_FLAG)) || 0) + Number(seconds);
  const need = SHRIEKER_RECHARGE[s.implant.system?.quality] ?? SHRIEKER_RECHARGE.common;
  const ready = bank >= need;
  await s.weapon.update({
    [`flags.${NS}.${SHRIEKER_BANK_FLAG}`]: ready ? 0 : bank,
    ...(ready ? { "system.magazineCur": Number(s.weapon.system?.magazineMax) || 1 } : {})
  });
  return ready;
}

/** Обработчик часов Состояний: отрезок (from, to] Календаря. */
export function shriekerClock(actor, { from, to }) {
  return shriekerAdvance(actor, Number(to) - Number(from));
}

/** Смена Раунда: 5 с каждому комбатанту за пройденный вперёд Раунд. */
export async function shriekerCombatRound(combat, changed) {
  const rounds = Number(changed?.round) - Number(combat?.previous?.round ?? Number(changed?.round) - 1);
  if (!(rounds > 0)) return;
  for (const c of combat.combatants ?? []) if (c.actor) await shriekerAdvance(c.actor, rounds * 5);
}
