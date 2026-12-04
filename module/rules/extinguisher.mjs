// module/rules/extinguisher.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Огнетушитель и Тушитель (core стр. 261, «Инструменты») — чистые правила.
//
//  Огнетушитель: «Когда его держат двумя руками, персонаж может за полудействие
//  потратить 1 заряд, и выстрелить шаблоном Spray (5м) – все «стандартное»
//  (наносящее 1d10 Dmg) пламя в шаблоне гаснет. За более мощное пламя бросается
//  бросок урона – если результат равен или ниже 10, пламя гаснет, если нет –
//  теряет один кубик урона на 1 Раунд.»
//  Тушитель: «за полудействие разбить баллон о себя или персонажа в пределах
//  S.b м, чтобы потушить Горение на цели» — без броска.
//
//  «Пламя» персонажа — его Горение, сила пламени — формула тика
//  (combat/condition-ticks.mjs::burningTickFormula, метка источника пламени).
//  «−1 кубик на 1 Раунд» — метка BURNING_WEAKENED_FLAG на горящем: ближайший
//  тик Горения бросает на кубик меньше и снимает метку (тик идёт в конце Хода
//  горящего, то есть в пределах Раунда).
// ════════════════════════════════════════════════════════════════════════════

export const EXTINGUISHER_FLAG = "extinguisher";
export const EXTINGUISHER_CHARGE_FLAG = "extinguisherCharge";
export const BURNING_WEAKENED_FLAG = "burningWeakened";
export const STANDARD_FLAME = "1d10";
export const EXTINGUISH_THRESHOLD = 10;

/** Оружие — струя Огнетушителя? */
export function isExtinguisherWeapon(item) {
  return !!item?.flags?.["warhammer-dbc"]?.[EXTINGUISHER_FLAG];
}

/** «Стандартное» пламя: формула ровно 1d10 (пустая формула — тоже книжный 1d10). */
export function isStandardFlame(formula) {
  const f = String(formula ?? "").replace(/\s+/g, "").toLowerCase();
  return !f || f === STANDARD_FLAME;
}

/**
 * Исход струи по одному горящему.
 * @param {string} formula  формула тика Горения
 * @param {?number} rollTotal  выпавший урон пламени (для нестандартного)
 * @returns {"out"|"weaken"}
 */
export function extinguisherOutcome(formula, rollTotal) {
  if (isStandardFlame(formula)) return "out";
  return Number(rollTotal) <= EXTINGUISH_THRESHOLD ? "out" : "weaken";
}

/**
 * Формула на кубик меньше: первый член NdX → (N−1)dX; 1dX пропадает вместе со
 * своим знаком. Без кубиков — без изменений.
 */
export function formulaMinusOneDie(formula) {
  const f = String(formula ?? "").trim();
  const m = f.match(/(\d*)d(\d+)/i);
  if (!m) return f;
  const n = m[1] === "" ? 1 : Number(m[1]);
  if (n > 1) return f.slice(0, m.index) + `${n - 1}d${m[2]}` + f.slice(m.index + m[0].length);
  // Убрать «1dX» с его знаком; если он был первым — снять и знак следующего «+».
  let rest = (f.slice(0, m.index) + f.slice(m.index + m[0].length)).replace(/\s+/g, "");
  rest = rest.replace(/^[+]/, "").replace(/[+-]$/, "").replace(/([+-])[+]/, "$1");
  return rest || "0";
}
