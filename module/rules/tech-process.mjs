// module/rules/tech-process.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Процессы и Энергия Техночудес (книга стр. 367–368, core-7 п.3). Чистые
//  функции, без Foundry; пишет sheets/tabs/tech.mjs.
//
//   • «Персонаж может выбрать вместо траты 1 🗲 получить 1 Усталости» —
//     energyShortfall: не хватает ⚡ на активацию или Процесс — остаток
//     Усталостью (с согласия игрока при активации).
//   • Процесс «после активации остаётся активным, пока персонаж не отключит
//     его» — после успешной активации чудо с Процессом встаёт в Процессы само.
//   • «(У)… можно держать в Процессах только по одному каждое» — второе
//     одноимённое не встаёт (uniqueProcessBlock).
//   • Доктрина: «только одну Доктрину среди активных Процессов» — новая
//     Доктрина выключает прежнюю (doctrinesToDrop).
//   • Манипула (Х): «требует хотя бы Х свободных рук» (manipulaHands).
//   • Цена Процессов в ⚡ — processEnergyTotal (в ⚙ — technomystic-talents.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

const isTech = i => i?.type === "techPower";
const typesOf = s => [s?.miracleType, ...(s?.extraTypes ?? []).map(e => e?.type)];

/** Есть ли у чуда тип (основной или дополнительный). */
export function techHasType(item, type) {
  return typesOf(item?.system).includes(type);
}

/** X типа «Манипула» — основной (rating) или дополнительный (x). 0 — не Манипула. */
export function manipulaHands(item) {
  const s = item?.system ?? {};
  if (s.miracleType === "manipula") return Math.max(0, Number(s.rating) || 0);
  const e = (s.extraTypes ?? []).find(t => t?.type === "manipula");
  return e ? Math.max(0, Number(e.x) || 0) : 0;
}

/** Процессы актора: Техночудеса с отметкой «держится». */
export function sustainedTechPowers(actor, { except = null } = {}) {
  return [...(actor?.items ?? [])].filter(i => isTech(i) && i.system?.sustained && i !== except && i.id !== except?.id);
}

/** Одинаковые ли это чудеса (две копии одного на листе). */
const sameMiracle = (a, b) => a?.name === b?.name || String(a?.name ?? "").split("/").some(h => h.trim() && itemHasName(b, h.trim()));

/** Причина, по которой Уникальный Процесс не встаёт, или "" — можно. */
export function uniqueProcessBlock(actor, item) {
  if (!item?.system?.uniqueProcess) return "";
  const twin = sustainedTechPowers(actor, { except: item }).find(p => sameMiracle(p, item));
  return twin ? `«${item.name}» — Уникальный Процесс: в Процессах уже есть такое же` : "";
}

/** Доктрины, которые надо выключить, если это чудо встаёт в Процессы. */
export function doctrinesToDrop(actor, item) {
  if (!techHasType(item, "doctrine")) return [];
  return sustainedTechPowers(actor, { except: item }).filter(p => techHasType(p, "doctrine"));
}

/** Суммарная цена Процессов в ⚡ за Ход. */
export function processEnergyTotal(actor) {
  return sustainedTechPowers(actor).reduce((sum, p) => sum + Math.max(0, Number(p.system?.sustainEnergy) || 0), 0);
}

/**
 * Оплата ⚡: сколько списать с Катушки и сколько добрать Усталостью.
 * @returns {{energyAfter:number, fatigue:number}}
 */
export function energyShortfall(energy, cost) {
  const have = Math.max(0, Number(energy) || 0);
  const need = Math.max(0, Number(cost) || 0);
  return { energyAfter: Math.max(0, have - need), fatigue: Math.max(0, need - have) };
}
