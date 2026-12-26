// module/rules/ship-crew.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Экипаж корабля (Книга Пустоты v4, гл. VI): штрафы порогов Численности (CP)
//  и Морали (CM), бунт на порогах CM 70/40/10, полуразрушенность.
//  Правило книги: штраф «становится»/«вырастает до» заменяет прежний, иначе
//  штрафы строк складываются.
// ════════════════════════════════════════════════════════════════════════════

export const MUTINY_THRESHOLDS = [70, 40, 10];

/**
 * Штрафы корабля от текущих CP и CM.
 * @returns {{mn:number, dt:number, spdHalf:boolean, bs:number, command:number, commandF:number,
 *   crewTasks:number, crippled:boolean, noBoarding:boolean}}
 */
export function crewPenalties(cp, cm) {
  const p = Number.isFinite(Number(cp)) ? Number(cp) : 100;
  const m = Number.isFinite(Number(cm)) ? Number(cm) : 100;
  return {
    mn: (p <= 50 ? -10 : 0) + (m <= 40 ? -10 : 0) + (m <= 10 ? -10 : 0),
    dt: m <= 10 ? -10 : 0,
    spdHalf: m <= 10,
    // Стрельба: −5 на CM 60, «вырастает до» −10 на CM 40.
    bs: m <= 40 ? -10 : m <= 60 ? -5 : 0,
    // Command корабля и экипажа: −5 / «становится» −15 / −30.
    command: m <= 10 ? -30 : m <= 50 ? -15 : m <= 80 ? -5 : 0,
    // Действия с Command(F) — ещё −5 на CP 40.
    commandF: p <= 40 ? -5 : 0,
    // Абордаж (и его отражение), отражение Ударил-отступил, Тушение пожара, Срочный ремонт.
    crewTasks: (p <= 60 ? -5 : 0) + (p <= 10 ? -20 : 0),
    crippled: p <= 20,
    noBoarding: p <= 10 || m <= 20
  };
}

/** Пороги бунта, которые CM пересекла вниз при правке before → after. */
export function mutinyThresholdsCrossed(before, after) {
  const b = Number(before), a = Number(after);
  if (!Number.isFinite(b) || !Number.isFinite(a) || a >= b) return [];
  return MUTINY_THRESHOLDS.filter(t => b > t && a <= t);
}

/** S орудия полуразрушенного корабля: вдвое, с округлением вверх. */
export function crippledStrength(s, crippled) {
  const v = Number(s) || 0;
  return crippled ? Math.ceil(v / 2) : v;
}
