// module/combat/venerable.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Venerable / Почтенный (Книга Машин стр. 58) — обвязка. Чистая часть —
//  rules/venerable.mjs.
//
//   • venerableAfterEvasion — проваленное (или неполное) Избегание Шагохода
//     (combat/walker.mjs): у пилота Талант — метка атаки на машине и строка
//     для карточки Избегания.
//   • venerableAdjustHit — урон по машине (combat/damage.mjs, ветка техники):
//     попадание этой атаки — сторона с наибольшей бронёй, Ходовая/Орудие →
//     Корпус; первое попадание — переброс урона, берётся меньший.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { ARMOUR_SIDES } from "../constants/vehicle.mjs";
import {
  VENERABLE_FLAG, hasVenerable, venerableSide, venerableLocation, damageDieFaces,
  venerableRerollTotal, venerableMark, venerableApplies
} from "../rules/venerable.mjs";

const NS = "warhammer-dbc";

/** После Избегания Шагохода: попадания остались — метка атаки. Возвращает строку карточки или "". */
export async function venerableAfterEvasion(vehicle, pilot, { attackId = "", remaining = 0 } = {}) {
  if (!vehicle || !(Number(remaining) > 0) || !attackId || !hasVenerable(pilot)) return "";
  await vehicle.setFlag(NS, VENERABLE_FLAG, venerableMark(attackId));
  const side = venerableSide(vehicle.system?.armour);
  return `<div class="roll-threshold" style="font-size:0.88em;">Почтенный (${esc(pilot.name)}): попадания этой атаки — `
    + `в сторону с наибольшей бронёй (${ARMOUR_SIDES[side] ?? side}), шасси и орудие — в корпус; `
    + "один бросок урона противник перебросит, берётся меньший.</div>";
}

/**
 * Попадание по машине: правка Почтенного, если метка этой атаки есть.
 * @returns {Promise<{data:object, note:string}>}
 */
export async function venerableAdjustHit(vehicle, damageData = {}) {
  const flag = vehicle?.getFlag?.(NS, VENERABLE_FLAG) ?? vehicle?.flags?.[NS]?.[VENERABLE_FLAG];
  if (!venerableApplies(flag, damageData.attackId)) return { data: damageData, note: "" };
  const side = venerableSide(vehicle.system?.armour);
  const data = { ...damageData, side, hitLocation: venerableLocation(damageData.hitLocation || "Корпус") };
  const parts = [`сторона ${ARMOUR_SIDES[side] ?? side}`];
  if (data.hitLocation !== damageData.hitLocation) parts.push(`${damageData.hitLocation} → Корпус`);
  const dice = Array.isArray(damageData.dmgDice) ? damageData.dmgDice : [];
  if (!flag.rerollUsed && dice.length) {
    const weapon = damageData.weaponUuid ? await fromUuid(damageData.weaponUuid).catch(() => null) : null;
    const roll = await new Roll(`${dice.length}d${damageDieFaces(weapon?.system?.damage)}`).evaluate();
    const fresh = (roll.dice?.[0]?.results ?? []).map(r => Number(r.result) || 0);
    const r = venerableRerollTotal(damageData.rawDamage, dice, fresh, damageData.dmgScale ?? null);
    data.rawDamage = r.kept;
    parts.push(`переброс урона ${r.first} / ${r.second} → ${r.kept}`);
    await vehicle.setFlag(NS, VENERABLE_FLAG, { ...flag, rerollUsed: true });
  }
  return { data, note: `Почтенный: ${parts.join(", ")}.` };
}
