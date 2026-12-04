// module/rules/venerable.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Venerable / Почтенный (Талант Дредноутов, Книга Машин стр. 58): «Когда он
//  использует Избегание от атаки и все равно получает попадание, он может
//  подставить под удар любую сторону, поменять попадание в шасси или орудие на
//  попадание в корпус, а также заставить противника перебросить один бросок на
//  урон от этой атаки и использовать любой из двух результатов по своему
//  желанию. Даёт трейт Heroic Presence».
//
//  Чистая часть. Все три выбора всегда в пользу Дредноута, поэтому система
//  делает их сама (как компьютерная игра): сторона — с наибольшей бронёй,
//  Ходовая/Орудие → Корпус, из двух бросков урона — меньший. Обвязка —
//  combat/venerable.mjs (метка после проваленного Избегания Шагохода и правка
//  попаданий этой атаки в combat/damage.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { swappedDamage } from "./die-swap.mjs";
import { itemHasName } from "./predicates.mjs";

export const VENERABLE_FLAG = "venerable";
/** «шасси или орудие» — части машины, которые Почтенный переводит в корпус. */
export const VENERABLE_TO_HULL = ["Ходовая", "Орудие"];
const SIDES = ["front", "side", "rear"];

/** Талант у пилота. */
export function hasVenerable(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "talent" && (itemHasName(i, "Venerable") || itemHasName(i, "Почтенный")));
}

/** Сторона с наибольшей бронёй (при равенстве — Лобовая, затем Бортовая). */
export function venerableSide(armour = {}) {
  return SIDES.reduce((best, s) => ((Number(armour?.[s]) || 0) > (Number(armour?.[best]) || 0) ? s : best), "front");
}

/** Часть машины после Почтенного: шасси и орудие — в корпус, прочее как есть. */
export const venerableLocation = loc => (VENERABLE_TO_HULL.includes(loc) ? "Корпус" : loc);

/** Грани первого кубика формулы урона («2d10+4» → 10), иначе 10. */
export function damageDieFaces(formula) {
  const m = /\d*d(\d+)/i.exec(String(formula ?? ""));
  return m ? Number(m[1]) : 10;
}

/**
 * Переброс одного броска урона: те же кубики заново, прибавки остаются.
 * Урон, удвоенный или уполовиненный до Поглощения (Беспомощная, Лезвия Душ, Инфракрасный), пересчитывается
 * от суммы до масштаба — тот же счёт, что у «Кубик→Успехи» (rules/die-swap.mjs::swappedDamage).
 * @param {number}   total    урон попадания
 * @param {number[]} dice     выпавшие кубики этого попадания
 * @param {number[]} reroll   новые кубики (столько же)
 * @param {{pre:number, double:boolean, halve:boolean}|null} [scale] масштаб урона карточки
 * @returns {{first:number, second:number, kept:number}} kept — меньший из двух
 */
export function venerableRerollTotal(total, dice = [], reroll = [], scale = null) {
  const first = Number(total) || 0;
  const sum = a => a.reduce((s, v) => s + (Number(v) || 0), 0);
  const second = swappedDamage({ current: first, pre: scale?.pre ?? null, die: sum(dice), successes: sum(reroll),
    double: !!scale?.double, halve: !!scale?.halve });
  return { first, second, kept: Math.min(first, second) };
}

/** Метка этой атаки на Дредноуте: попадания с тем же attackId правятся Почтенным. */
export const venerableMark = attackId => ({ attackId: String(attackId || ""), rerollUsed: false });

/** Попадание этой атаки, которое правит Почтенный (метка есть, attackId совпал). */
export function venerableApplies(flag, attackId) {
  return !!flag?.attackId && !!attackId && flag.attackId === String(attackId);
}
