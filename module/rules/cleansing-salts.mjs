// module/rules/cleansing-salts.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Очищающие Соли (core стр. 261, «Инструменты») — чистые правила.
//  «При купании персонаж теряет ½Cor.b (окр.▲)d5 Порчи, и получает ½Cor.b
//  (окр.▲)d10 урона во все Характеристики. Этот урон восстанавливается в 4 раза
//  медленнее чем обычно – 1 в 4 часа. … при Cor 50+ он должен пройти тест на
//  W–(Cor–50), чтобы не пытаться всеми силами выпрыгнуть из ванной до
//  завершения процедуры. Прерванная процедура тратит соли и наносит только
//  половину урона в Характеристики (замените d10 на d5 в броске), но не
//  уменьшает Cor. Если урон в Характеристики опустил W персонажа до 0, он …
//  перманентно теряет одну случайную мутацию и Трейт Psyker … Если он опускает
//  его Т до 0, персонаж умирает и не может тратить Inf … Персонаж с Cor 0-19
//  … в течение следующей недели, или пока его Cor не увеличится до 20+,
//  уменьшает всю полученную Порчу вдвое (окр.▼).»
//
//  «Все Характеристики» — девять основных (без Бесчестия). Урон в каждую —
//  свой бросок? Книга даёт один бросок («½Cor.b d10 урона во все»): один
//  бросок ложится в каждую [допущение, как у крит-строк «1d10 урона в WS и BS»].
// ════════════════════════════════════════════════════════════════════════════

export const SALTS_FLAG = "cleansingSaltsUntil";
export const SALTS_RECOVERY_HOURS = 4;
export const SALTS_WEEK = 7 * 24 * 3600;
export const SALTS_CHARS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

/** Кубиков: ½Cor.b, окр. вверх. */
export function saltsDice(corBonus) {
  return Math.ceil(Math.max(0, Number(corBonus) || 0) / 2);
}

/** Формулы процедуры: потеря Порчи и урон в Характеристики (прерванная — d5 и без снятия Порчи). */
export function saltsFormulas(corBonus, { interrupted = false } = {}) {
  const n = saltsDice(corBonus);
  return {
    corruption: (!n || interrupted) ? "" : `${n}d5`,
    damage: n ? `${n}${interrupted ? "d5" : "d10"}` : ""
  };
}

/** Тест «не выпрыгнуть»: нужен с Cor 50, модификатор −(Cor−50). null — не нужен. */
export function saltsEscapeMod(cor) {
  const c = Number(cor) || 0;
  return c >= 50 ? -(c - 50) : null;
}

/** Порча 0–19 — получает защиту на неделю. */
export function saltsGrantsWard(cor) {
  return (Number(cor) || 0) < 20;
}

/**
 * Прибавка Порчи под защитой Солей: вдвое (окр. вниз). Защита кончается
 * через неделю или когда Cor дошла до 20+.
 * @returns {number} новое значение Порчи
 */
export function saltsWardedCorruption(before, after, until, now) {
  const b = Number(before) || 0, a = Number(after) || 0;
  if (!(a > b) || !(Number(until) >= Number(now)) || b >= 20) return a;
  return b + Math.floor((a - b) / 2);
}

/** Защита кончилась насовсем: Порча дошла до 20+. */
export function saltsWardEnds(before, after) {
  return Math.max(Number(before) || 0, Number(after) || 0) >= 20;
}
