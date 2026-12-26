// module/rules/warp-exit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Шаг 5 «Выход из варпа» (Книга Пустоты v4, гл. IX), «Быстрый способ»:
//  точность задана Шагом 1 — Успех Чтения знамений или 1 по Таблице Оценки
//  длительности Проводником → Точный выход; 2–3 → Слегка отклонившийся;
//  4–5 → Значительно отклонившийся. Тест Navigation (Warp) −20 — только если
//  Проводник видел Маяк (у Точного — наоборот, если не видел).
// ════════════════════════════════════════════════════════════════════════════

/** Точность выхода по итогу Чтения знамений. */
export function omenAccuracy(success, estimateRoll) {
  if (success || Number(estimateRoll) === 1) return "exact";
  return Number(estimateRoll) <= 3 ? "slight" : "significant";
}

/** Нужен ли тест Navigation (Warp) −20 на этой ступени. */
export const exitNeedsTest = (accuracy, beaconSeen) => (accuracy === "exact" ? !beaconSeen : !!beaconSeen);

/**
 * Следующая ступень выхода.
 * @param {"exact"|"slight"|"significant"} accuracy
 * @param {boolean|null} testSuccess — итог теста −20, null если теста не было
 * @returns {{exit: "exact"|"inaccurate"|null, next: string|null, rollMod: number}}
 *   exit null — нужна ещё одна ступень (next) с новым тестом.
 */
export function exitStep(accuracy, testSuccess) {
  if (accuracy === "exact") {
    if (testSuccess === false) return { exit: "inaccurate", next: null, rollMod: 40 };
    return { exit: "exact", next: null, rollMod: 0 };
  }
  if (accuracy === "slight") {
    if (testSuccess) return { exit: "exact", next: null, rollMod: 0 };
    return { exit: "inaccurate", next: null, rollMod: 0 };
  }
  if (testSuccess) return { exit: null, next: "slight", rollMod: 0 };
  return { exit: "inaccurate", next: null, rollMod: 40 };
}

/** Срочный выход по приказу капитана: значительно отклонившийся без теста, +40 к броску. */
export const EMERGENCY_EXIT_MOD = 40;
