// module/rules/psy-resist.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Сопротивление психосиле — ВСТРЕЧНЫЙ тест (книга стр. 25 и 289, core-5 п.1).
//  Карточка психотеста кладёт сторону псайкера (Успехи и Порог) в кнопку
//  «Запросить тест Сопротивления» (sheets/tabs/psychic.mjs); hooks.mjs
//  (.psy-resist-request-btn → genericTest) превращает её в opposedRequest, и
//  тест цели сразу публикует сравнение через rules/test-kind.mjs::resolveOpposed
//  (actor-sheet.mjs::_maybePostOpposedComparison). resolveOpposed не меняем.
//  Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

/** data-атрибуты стороны псайкера для кнопки сопротивления (Успехи успешного психотеста). */
export function psyResistDataset({ deg, success = true, threshold, unnatural = false, roll = null }) {
  // roll — выпавшее у псайкера число: карточка встречного теста печатает его
  // рядом с Порогом (rules/test-kind-widget.mjs), без него было «бросок undefined».
  return `data-caster-deg="${Math.abs(Number(deg) || 0)}" data-caster-success="${success ? 1 : ""}"`
    + ` data-caster-threshold="${Number(threshold) || 0}" data-caster-unnatural="${unnatural ? 1 : ""}"`
    + (roll == null ? "" : ` data-caster-roll="${Number(roll) || 0}"`);
}

/**
 * dataset кнопки → сторона инициатора встречного теста или null (старая
 * карточка без Успехов — тест цели остаётся одиночным, как раньше).
 * Кнопка появляется только у успешной манифестации, отсюда success по умолчанию.
 */
export function psyResistSide(ds = {}) {
  if (ds.casterDeg == null || ds.casterDeg === "") return null;
  return {
    deg: Math.abs(Number(ds.casterDeg) || 0),
    success: ds.casterSuccess == null ? true : ds.casterSuccess === "1",
    threshold: Number(ds.casterThreshold) || 0,
    unnatural: ds.casterUnnatural === "1",
    // Старая карточка без числа — null, виджет пишет «—».
    roll: ds.casterRoll == null || ds.casterRoll === "" ? null : Number(ds.casterRoll)
  };
}

/** Итог встречного теста для подписи: победил ли псайкер и с каким перевесом. */
export function psyResistOutcome(result) {
  const casterWins = result?.winner === "mine";
  return { casterWins, margin: Number(result?.margin) || 0, tie: !result?.winner };
}
