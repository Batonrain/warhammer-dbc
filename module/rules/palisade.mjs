// module/rules/palisade.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Стойка Частокол (стр. 38, ключ стойки «rapidstrike» — constants/combat.mjs):
//  «Один раз до начала своего следующего Хода, когда персонаж или его союзник
//  в базовом контакте с ним подвергается рукопашной атаке оружием с меньшим
//  Rng, чем его собственное, он может совершить одну Свободную Атаку по
//  атакующему до того, как тот нанесет свой удар».
//
//  Не «по совершающему Натиск» — то отдельное Закрепление глефы/копья (стр. 40).
//  «Один раз» держит общий лимит Свободной Атаки (раз в Раунд,
//  combat/free-attack.mjs::freeAttackAvailable). Карточку предлагает
//  combat/attack.mjs рядом с Прикрывающей Стойкой.
//
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

export const PALISADE_STANCE = "rapidstrike";
const PALISADE_CATEGORIES = ["Глефа", "Копьё", "Копье", "Штык"];

/** Rng древкового оружия в руках (наибольший среди надетого Глефа/Копьё/Штык). */
export function palisadeReach(actor) {
  let best = 0;
  for (const i of actor?.items ?? []) {
    if (i?.type !== "weapon" || !i.system?.equipped) continue;
    if (!PALISADE_CATEGORIES.includes(String(i.system?.meleeCategory ?? ""))) continue;
    best = Math.max(best, Number(i.system?.range) || 0);
  }
  return best;
}

/** Даёт ли Частокол этого актора Свободную Атаку по оружию с данным Rng. */
export function palisadeTriggers(actor, attackerWeaponRange) {
  if (actor?.system?.meleeStance !== PALISADE_STANCE) return false;
  const reach = palisadeReach(actor);
  return reach > 0 && (Number(attackerWeaponRange) || 0) < reach;
}
