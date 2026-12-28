// module/rules/haywire-reduction.mjs
// ════════════════════════════════════════════════════════════════════════
//  Ослабление ЭМИ-поля (Haywire) имплантами — сколько вычесть из мощности
//  поля, прежде чем искать строку таблицы (combat/damage.mjs::_applyHaywire).
//
//  Клеть Старца Таксиарха (core стр. 263–275): «Персонаж считает любой эффект
//  Haywire на 2 меньше, чем он есть… Best.Q: уменьшает Haywire на –3/–6».
//  Пассивная часть — возможность на импланте: implant.cageOfElderTaxiarch (−2)
//  на всех Качествах, implant.cageOfElderTaxiarch.best (−3) — запись с гейтом
//  «Качество Best». Активная часть — кнопка на импланте за 1⚙ (не Poor.Q), включает
//  implant.cageOfElderTaxiarch.active до начала следующего Хода: себе удвоенное
//  ослабление, всем в 3 м — обычное (их собирает combat/damage.mjs::_applyHaywire).
//
//  Чистая функция: hasFlag передаёт вызывающий (hasRuleFlag актора), чтобы
//  модуль не тянул сбор правил и проверялся на литерале.
// ════════════════════════════════════════════════════════════════════════

export const CAGE_TAXIARCH_FLAG = "implant.cageOfElderTaxiarch";
export const CAGE_TAXIARCH_BEST_FLAG = "implant.cageOfElderTaxiarch.best";
export const CAGE_TAXIARCH_ACTIVE_FLAG = "implant.cageOfElderTaxiarch.active";
export const CAGE_TAXIARCH_RADIUS_M = 3;
/** Аурамитовое Экранирование (стр. 238): «расчётную силу Haywire на эту броню на 6» — Возможность на системе брони. */
export const AURAMITE_FLAG = "armour.auramiteShielding";
export const AURAMITE_HAYWIRE_REDUCTION = 6;

/** Обычное ослабление Клети актора (без активации): 3 у Best.Q, 2 у остальных, 0 без Клети. */
const cageBase = hasFlag => hasFlag(CAGE_TAXIARCH_BEST_FLAG) ? 3 : hasFlag(CAGE_TAXIARCH_FLAG) ? 2 : 0;

/** Сколько даёт соседям в 3 м включённая Клеть этого актора («расширить обычный эффект»). */
export function cageSharedAmount(hasFlag) {
  return typeof hasFlag === "function" && hasFlag(CAGE_TAXIARCH_ACTIVE_FLAG) ? cageBase(hasFlag) : 0;
}

/**
 * Насколько импланты актора ослабляют поле Haywire. Best.Q заменяет базовое
 * (−3 вместо −2), а не складывается с ним: это одна и та же Клеть. Включённая —
 * вдвое (−4/−6). `shared` — лучшее, что дают включённые Клети соседей в 3 м;
 * берётся большее из своего и соседского, не сумма.
 * @param {(key:string)=>boolean} hasFlag
 * @returns {{amount:number, label:string}}
 */
export function haywireImplantReduction(hasFlag, { shared = 0 } = {}) {
  const base = typeof hasFlag === "function" ? cageBase(hasFlag) : 0;
  const own = base && hasFlag(CAGE_TAXIARCH_ACTIVE_FLAG) ? base * 2 : base;
  if (shared > own) return { amount: shared, label: "Клеть Старца Таксиарха союзника (3 м)" };
  if (!own) return { amount: 0, label: "" };
  return { amount: own, label: own > base ? "Клеть Старца Таксиарха (включена)" : "Клеть Старца Таксиарха" };
}
