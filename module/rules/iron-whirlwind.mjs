// module/rules/iron-whirlwind.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Псалом Железного Вихря (Киберпсалмы, пассивное, core стр. 377; пачка Ж):
//  «Техножрец может тратить по 1 ⚙ вместо 1 Реакции на атаки мехадендритами.
//   Атаки Дендрит-Лезвиями и Мехатендрилами стоят по ½ ⚙ вместо 1 ⚙ каждая
//   (окр.▲ после всех атак). Он по-прежнему не может атаковать одним
//   мехадендритом более одного раза в Ход.»
//  Как считается: окно атаки (sheets/attack/dialog.mjs) в режиме «за Реакцию»
//  предлагает заплатить ⚙; половинные атаки за Ход копятся меткой
//  ironWhirlwindHalves (rules/turn-flags.mjs) — первая половинка стоит 1 ⚙,
//  вторая 0 и т.д. («окр.▲ после всех атак»). Запрет «одним дендритом дважды»
//  остаётся прежним (DENDRITE_REACTION_FLAG). Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

export const IRON_WHIRLWIND_HALVES_FLAG = "ironWhirlwindHalves";

/** Есть ли у жреца Псалом Железного Вихря. */
export const hasIronWhirlwind = actor => [...(actor?.items ?? [])].some(i =>
  i?.type === "techPower" && itemHasName(i, "Psalm of the Iron Whirlwind"));

/** Дендрит-Лезвие или Мехатендрил — атака за ½ ⚙. */
export const isHalfCostDendrite = item => itemHasName(item, "Dendrite Blade") || itemHasName(item, "Mechatendril");

/**
 * Сколько ⚙ списать за эту атаку и сколько половинок станет за Ход.
 * @param {object} item — оружие-дендрит
 * @param {number} halves — половинных атак уже было в этот Ход
 */
export function ironWhirlwindCost(item, halves = 0) {
  const n = Math.max(0, Number(halves) || 0);
  if (!isHalfCostDendrite(item)) return { cost: 1, halves: n };
  return { cost: Math.ceil((n + 1) / 2) - Math.ceil(n / 2), halves: n + 1 };
}
