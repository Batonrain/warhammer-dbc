// module/rules/tank-ace.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Tank Ace / Танковый Ас (Талант Пилота): «Персонаж может использовать Таланты
//  группы Стрелок на орудии, которым управляет лично, а как командир машины —
//  передать до ½ I.b (окр.▲) своих Талантов Стрелок остальной команде под его
//  Командным Присутствием, но только для орудий техники».
//
//  Выстрел орудием техники идёт от актора-машины (sheets/vehicle-sheet.mjs →
//  combat/attack.mjs), поэтому Таланты Стрелка оператора туда сами не попадают —
//  ровно то, что Талант снимает. Здесь — какие Таланты Стрелка действуют на
//  выстреле орудием машины: свои у оператора с Танковым Асом и переданные
//  командиром с Танковым Асом (первые ½ I.b по списку GUNNER_TALENTS —
//  выбор командира системой не ведётся, берутся по порядку). Под Командным
//  Присутствием считается весь экипаж на станциях той же машины.
//  Действуют они через rules/gunner-talents.mjs::withVehicleGunnerTalents.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { GUNNER_TALENTS, hasGunnerTalent } from "./gunner-talents.mjs";

export function hasTankAce(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "talent" && (itemHasName(i, "Tank Ace") || itemHasName(i, "Танковый Ас")));
}

/** «до ½ I.b (окр.▲)». */
export const tankAceShareLimit = intBonus => Math.ceil(Math.max(0, Number(intBonus) || 0) / 2);

/**
 * Таланты Стрелка, которые работают на выстреле орудием машины: считаются внутри броска атаки и не требуют
 * галочки окна атаки или снижения штрафа прицеливания (окно машины их не передаёт, ревью 04.12 п.4).
 * Меткий Выстрел, Прикладная Физика, Огонь на Подавление.
 */
export const VEHICLE_FIRE_GUNNER_TALENTS = Object.freeze(["crackShot", "appliedPhysics", "saturationFire"]);

/** Таланты Стрелка актора (id списка GUNNER_TALENTS), действующие на орудии машины, в порядке списка. */
export const gunnerTalentIdsOf = actor =>
  Object.keys(GUNNER_TALENTS).filter(id => VEHICLE_FIRE_GUNNER_TALENTS.includes(id) && hasGunnerTalent(actor, id));

/**
 * Таланты Стрелка на выстреле орудием машины.
 * @param {{operator?:object|null, commander?:object|null}} crew оператор станции орудия и командир машины
 * @returns {{ids:string[], own:string[], shared:string[]}}
 */
export function tankAceVehicleTalents({ operator = null, commander = null } = {}) {
  const own = operator && hasTankAce(operator) ? gunnerTalentIdsOf(operator) : [];
  const shared = commander && commander !== operator && hasTankAce(commander)
    ? gunnerTalentIdsOf(commander).slice(0, tankAceShareLimit(commander.system?.characteristics?.int?.bonus)) : [];
  return { ids: [...new Set([...own, ...shared])], own, shared };
}
