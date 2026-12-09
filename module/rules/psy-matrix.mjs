// module/rules/psy-matrix.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Матрица Тантал (стр. 224) и Путь Силы «Телесная Конверсия» (стр. 291).
//
//  Конверсия: после успешного психотеста +T.b Успехов и 1d10 урона в T;
//  Астартес, демоны и Одержимые не могут. Матрица Тантал в надетом
//  Психосиловом оружии: «получает только 1d5 урона в Т вместо 1d10. Эта матрица
//  также позволяет Астартес, Одержимым, и Демонхостам (но не демонам в других
//  формах) использовать Телесную Конверсию, но они будут получать обычные 1d10
//  урона в Т и только ½ бонусных Успехов (окр.▲)».
//
//  Чистый модуль: актор и предметы читаются, ничего не пишется.
// ════════════════════════════════════════════════════════════════════════════

const TANTALUS = /tantalus matrix|матрица тантал/i;

/** Есть ли Матрица Тантал на надетом оружии в руках. */
export function holdsTantalusMatrix(actor) {
  const items = [...(actor?.items ?? [])];
  const held = new Set(items.filter(i => i?.type === "weapon" && i.system?.equipped).map(i => i.id));
  return items.some(i => i?.type === "weaponMod" && held.has(i.system?.installedOn) && TANTALUS.test(String(i.name ?? "")));
}

/**
 * Как работает Телесная Конверсия для актора.
 * @param {object} actor
 * @param {{astartes?:boolean, daemon?:boolean}} kind  признаки (вычисляет вызывающий — у них свои читатели)
 * @returns {{allowed:boolean, die:string, half:boolean, matrix:boolean}}
 */
export function corpusConversionMode(actor, { astartes = false, daemon = false } = {}) {
  const matrix = holdsTantalusMatrix(actor);
  const sys = actor?.system ?? {};
  const hostOrPossessed = !!(sys.possessed || sys.daemonhost);
  const barred = astartes || hostOrPossessed || daemon;
  if (!barred) return { allowed: true, die: matrix ? "1d5" : "1d10", half: false, matrix };
  // Матрица открывает путь Астартес, Одержимым и Демонхостам — не прочим демонам.
  const opened = matrix && (astartes || hostOrPossessed);
  return { allowed: opened, die: "1d10", half: opened, matrix };
}

/** Бонусные Успехи Конверсии: T.b, у «открытых матрицей» — ½ (окр.▲). */
export function corpusBonusSuccesses(tb, half) {
  const n = Math.max(0, Number(tb) || 0);
  return half ? Math.ceil(n / 2) : n;
}
