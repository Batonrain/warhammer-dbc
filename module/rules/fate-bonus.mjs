// module/rules/fate-bonus.mjs
//
// Трата Очка Судьбы/Бесчестья на «+10 к броску».
//
// Бонус идёт В ПОРОГ, а выпавшее на кубе остаётся как есть. Прежняя правка
// значения куба (rv − 10) ломала две вещи: во-первых, от значения куба зависят
// критические результаты и место попадания (перевёрнутые цифры) — подменяя куб,
// мы подменяли и их; во-вторых, при низком броске вычитать было уже некуда
// (5 − 10 упиралось в 1), и лишняя Степень Успеха не появлялась, хотя по
// правилам +10 к тесту её даёт.

import { testOutcome } from "./roll-outcome.mjs";
/** Сколько даёт одно Очко. */
export const FATE_BONUS = 10;

/**
 * Итог теста после надбавки. Куб не перебрасывается: меняется только порог.
 * Возвращает null, если порог или бросок не разобрались — тогда надбавку
 * применять не к чему и Очко тратить нельзя.
 */
export function fateBonusOutcome({ rv, threshold, bonus = FATE_BONUS } = {}) {
  // Number(null) === 0, поэтому пустое значение отсеиваем до приведения:
  // «порога не нашлось» и «порог равен нулю» — разные случаи.
  const num  = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));
  const roll = num(rv);
  const base = num(threshold);
  const add  = num(bonus);
  if (!Number.isFinite(roll) || !Number.isFinite(base) || !Number.isFinite(add)) return null;

  const raised  = base + add;
  // Степени считаются от нового порога — так же, как в обычном тесте.
  const { success, deg: degrees } = testOutcome(roll, raised);
  return { base, bonus: add, threshold: raised, rv: roll, success, degrees };
}

/**
 * Итог успешного теста после траты Очка «Успех»: к степеням прибавляются Успехи. Провал не лечится
 * («+1 Успех к УСПЕШНОМУ тесту») — тогда null. Куб и порог не меняются.
 */
export function successBonusOutcome({ rv, threshold, extra = 1 } = {}) {
  const base = fateBonusOutcome({ rv, threshold, bonus: 0 });
  if (!base?.success) return null;
  const add = Math.max(0, Math.trunc(Number(extra) || 0));
  return { ...base, extra: add, degrees: base.degrees + add };
}

/**
 * Опции атаки для ПЕРЕБРОСА за Очко: купленный Успех (opts.extraDeg, apps/infamy-success.mjs) относился к
 * прежнему результату, а переброс — новый бросок (решение владельца 27.10.2026), поэтому его сбрасываем.
 * «+10» и сдвиг места попадания — тот же результат, там extraDeg сохраняется. Исходный объект не меняется.
 */
export function withoutBoughtSuccess(opts) {
  const { extraDeg: _dropped, ...rest } = opts ?? {};
  return rest;
}
