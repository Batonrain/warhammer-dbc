// module/rules/heavy-body.mjs
// ════════════════════════════════════════════════════════════════════════
//  ТЯЖЁЛОЕ ТЕЛО — запреты движения и брони у Черт, которые делают тело
//  слишком тяжёлым для обычного передвижения (Sahara 2, 5, 576-51a6):
//
//   • Fleshmetal Body / Тело Из Плотеметалла (Облитератор): «Не способен
//     носить броню … не может совершать Прыжки или Бег, скорость Натиска
//     уменьшается до скорости Полного Движения»;
//   • Lumbering Giant / Громыхающий Гигант (Секутор): «не может совершать
//     Бег, Прыжки или движение со SPD×3 в Ход (кроме телепортации)».
//
//  Что считает система:
//   • Бег и Прыжок — кнопки отказывают (combat/movement-actions.mjs);
//   • Облитератор: Натиск — не дальше Полного Движения (SPD×2), Бег на листе
//     урезан до той же дальности (rules/character/movement.mjs,
//     heavyBodyMovementCap);
//   • Гигант (книга, стр. 114): Натиск разрешён (SPD×3), но вся сумма
//     движения за Ход — не больше SPD×3 (heavyBodyTurnCap ограничивает лимит
//     пути rules/movement-path.mjs::grantMoveAllowance; телепорт в путь не
//     входит и так);
//   • броня — Облитератору нельзя надеть никакую, кроме поглощённой
//     Самоперековыванием (метка Живого Арсенала на броне) — sheets/tabs/
//     gear.mjs::equipItem; уже надетую на старых листах не снимаем;
//   • Расчленитель (Талант Облитератора) в режиме ближнего боя «убирает
//     ограничение на Бег и скорость Натиска» — Прыжки остаются запрещены.
//
//  Чистый модуль без Foundry.
// ════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { mutilatorActive, ARSENAL_FLAG } from "./obliterator-talents.mjs";
import { spdOfMovement } from "./speed-multipliers.mjs";

export const HEAVY_BODIES = Object.freeze([
  { names: ["Fleshmetal Body", "Тело Из Плотеметалла"], label: "Тело Из Плотеметалла", noArmour: true, mutilator: true, cap: "move" },
  { names: ["Lumbering Giant", "Громыхающий Гигант"], label: "Громыхающий Гигант", noArmour: false, mutilator: false, cap: "spd3" }
]);

/** Черта тяжёлого тела у актора (первая найденная) или null. */
export function heavyBodyOf(actor) {
  const traits = [...(actor?.items ?? [])].filter(i => i?.type === "trait");
  return HEAVY_BODIES.find(b => traits.some(i => b.names.some(n => itemHasName(i, n)))) ?? null;
}

/** Ограничены ли Бег и Натиск: тяжёлое тело и Расчленитель не снял ограничение. */
export function heavyBodyLimitsRun(actor) {
  const body = heavyBodyOf(actor);
  return !!body && !(body.mutilator && mutilatorActive(actor));
}

/**
 * Дистанции листа под тяжёлым телом: Облитератор — Натиск и Бег не дальше
 * Полного Движения; Гигант — ничто не дальше SPD×3 (Натиск целиком).
 * Без тела (старый вызов) — как у Облитератора.
 */
export function heavyBodyMovementCap({ halfMove, move, charge, run, spd = halfMove }, body = null) {
  const lim = body?.cap === "spd3" ? spd * 3 : move;
  return { halfMove, move: Math.min(move, lim), charge: Math.min(charge, lim), run: Math.min(run, lim) };
}

/** Потолок суммы движения за Ход в метрах (Гигант — SPD×3) или null — нет. */
export function heavyBodyTurnCap(actor) {
  const body = heavyBodyOf(actor);
  if (body?.cap !== "spd3") return null;
  const spd = spdOfMovement(actor?.system?.movement);
  return spd > 0 ? spd * 3 : null;
}

/**
 * Причина запрета действия или "" — можно.
 * @param {"run"|"jump"} what  Бег (Расчленитель снимает запрет) или Прыжок (не снимает)
 */
export function heavyBodyMoveBan(actor, what) {
  const body = heavyBodyOf(actor);
  if (!body) return "";
  if (what === "run" && !heavyBodyLimitsRun(actor)) return "";
  return `${body.label}: ${what === "run" ? "Бег" : "Прыжки"} ${what === "run" ? "невозможен" : "невозможны"}.`;
}

/** Причина запрета надеть этот предмет брони или "" — можно. */
export function heavyBodyArmourBan(actor, item) {
  if (item?.type !== "armor") return "";
  if (item.flags?.["warhammer-dbc"]?.[ARSENAL_FLAG] ?? item.getFlag?.("warhammer-dbc", ARSENAL_FLAG)) return "";
  const body = heavyBodyOf(actor);
  return body?.noArmour ? `${body.label}: броню носить нельзя — Облитератор формирует её из собственного тела.` : "";
}

/**
 * Тело Из Плотеметалла (стр. 127, 596-r1): «Не способен … использовать обычное
 * оружие и инструменты — формирует их из собственного тела». Взять в руки можно
 * только ассимилированное Живым Арсеналом и встроенное (естественное) оружие.
 * @returns {string} причина запрета или ""
 */
export function heavyBodyGearBan(actor, item) {
  if (item?.type !== "weapon" && item?.type !== "tool") return "";
  const f = k => item.flags?.["warhammer-dbc"]?.[k] ?? item.getFlag?.("warhammer-dbc", k);
  if (f(ARSENAL_FLAG) || f("integralAttack")) return "";
  const body = heavyBodyOf(actor);
  if (!body?.noArmour) return "";
  return `${body.label}: обычное ${item.type === "tool" ? "снаряжение-инструмент" : "оружие"} не берёт — только ассимилированное Живым Арсеналом.`;
}
