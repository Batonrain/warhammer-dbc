// module/rules/haywire-field.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Поле ЭМИ на карте (Haywire (X), core стр. 168; crb пачка А п.7): «создаёт
//  сферическую область радиусом X… Изначальная мощность ЭМИ-поля определяется
//  броском 1d10, после чего оно каждый Ход затухает на 2». Чистая арифметика
//  поля; Region и раздача — regions/haywire-zone.mjs.
//
//  Затухание считается по Раундам боя — тот же шаг, что у мощности поля на
//  самом акторе (combat/bone-head.mjs::decayHaywireFields).
// ════════════════════════════════════════════════════════════════════════════

/** Шаг затухания за Раунд. */
export const HAYWIRE_FIELD_DECAY = 2;

/** Мощность поля спустя `rounds` Раундов (не ниже 0). */
export function haywireFieldPowerAfter(power, rounds) {
  return Math.max(0, (Number(power) || 0) - HAYWIRE_FIELD_DECAY * Math.max(0, Number(rounds) || 0));
}

/** Поле ещё действует (мощность 1–2 — «Незначительно», но поле есть; 0 — рассеялось). */
export const haywireFieldAlive = power => (Number(power) || 0) > 0;

/** Кому из стоящих в поле его ещё не применяли (uuid акторов). */
export function haywireFieldNewcomers(insideUuids, affectedUuids) {
  const done = new Set(affectedUuids ?? []);
  return [...new Set(insideUuids ?? [])].filter(u => u && !done.has(u));
}
