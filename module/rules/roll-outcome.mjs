// module/rules/roll-outcome.mjs
//
// Фаза 5b конвейера теста (docs/architecture-plan.md, этап 2): исход уже
// брошенного d100 против уже посчитанного порога. Одна и та же формула книги
// была переписана вручную минимум в 25 файлах — здесь она живёт один раз.
//
// Сам бросок (new Roll("1d100")) и выбор переброса (rules/reroll-pick.mjs)
// остаются на месте вызова: это объект Foundry, нужный карточке чата для
// анимации кубиков, и его централизация — отдельная задача.

/**
 * Исход теста: успех/провал и степень.
 *
 * @param {number}  rv           результат d100
 * @param {number}  threshold    итоговый порог теста
 * @param {object}  [opts]
 * @param {boolean} [opts.autoSuccess] тест засчитан успешным независимо от
 *   броска (Беспомощная цель, Infamy ≥ рейтинг Страха и т.п.). Степень всё
 *   равно считается от порога, но не может уйти ниже 1, даже если сам бросок
 *   формально был бы провалом.
 * @param {object}  [opts.crit] расширение крит-диапазона ({successExtra,
 *   failExtra} — см. criticalOutcome ниже).
 *
 * Критический Успех/Провал решает исход (книга, стр. 25: натуральные 1–5 и
 * 96–100 «всегда приводят к драматическому Успеху/Провалу независимо от
 * Предела»; решение Сергея 27.11.2026 по сверке core, вопрос 1): бросок 4
 * при Пороге 3 — Успех (1 Успех), бросок 97 при Пороге 110 — Провал
 * (1 Провал). autoSuccess сильнее: тест засчитан без оглядки на бросок.
 * @returns {{success: boolean, deg: number}}
 */
export function testOutcome(rv, threshold, { autoSuccess = false, crit = null } = {}) {
  const c = criticalOutcome(rv, crit ?? {});
  const success = autoSuccess || (c.success ? true : c.failure ? false : rv <= threshold);
  const deg = success
    ? Math.max(1, Math.floor((threshold - rv) / 10) + 1)
    : Math.max(1, Math.floor((rv - threshold) / 10) + 1);
  return { success, deg };
}

/**
 * Степени со знаком: +N Успехов, −N Провалов (расширенные тесты Крафта,
 * обучение, ритуалы, встречные броски кораблей). Тот же testOutcome — с критами.
 */
export function signedDegrees(rv, threshold, opts) {
  const { success, deg } = testOutcome(rv, threshold, opts);
  return success ? deg : -deg;
}

/**
 * Критический Успех/Провал (стр. 25): натуральные 1–5 и 96–100 всегда
 * драматичны, независимо от Предела и степени — этим отличается от `deg`
 * выше, который степень как раз от Предела и считает. Диапазон расширяется
 * `successExtra`/`failExtra` — то, что собирает
 * rules/resolve-test.mjs::critModsFromRules из эффектов `critRangeMod`.
 *
 * @param {number}  rv           результат d100 (натуральный, до модификаторов)
 * @param {object}  [opts]
 * @param {number}  [opts.successExtra] на сколько шире 1–5 снизу
 * @param {number}  [opts.failExtra]    на сколько шире 96–100 сверху
 * @returns {{success:boolean, failure:boolean}}
 */
export function criticalOutcome(rv, { successExtra = 0, failExtra = 0 } = {}) {
  const successRange = 5 + (Number(successExtra) || 0);
  const failRange     = 5 + (Number(failExtra) || 0);
  return {
    success: rv <= successRange,
    failure: rv >  100 - failRange
  };
}
