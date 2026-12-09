// module/rules/once-limit.mjs
// Ограничение переброса «раз за …» записи Конструктора (kind:"reroll", поле rerollLimit):
// ключ вида once:<единица>:<id предмета>-<id записи>. Единицы — rules/cooldown.mjs::THROTTLE_UNITS.

const PREFIX = "once";

export const onceLimitKey = (unit, id) => `${PREFIX}:${unit}:${id}`;

/** @returns {{unit:string, key:string}|null} null — это не общий счётчик (свой ограничитель или его нет). */
export function parseOnceLimit(limit) {
  const [p, unit, ...rest] = String(limit ?? "").split(":");
  return p === PREFIX && unit && rest.length ? { unit, key: `reroll-${rest.join(":")}` } : null;
}
