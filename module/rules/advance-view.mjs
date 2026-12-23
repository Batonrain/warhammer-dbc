// module/rules/advance-view.mjs
// Режим развития на листе: точки купленных шагов, цена следующего шага и полоса
// опыта. Сами цены считает sheets/tabs/advance.mjs, здесь только показ.

/** Буква и название категории цены (стр. 23-24). book — цену называет сама книга. */
export const PRICE_CATS = {
  ally:    { letter: "Д", word: "дружественная", many: "дружественные" },
  neutral: { letter: "Н", word: "нейтральная",   many: "нейтральные" },
  enemy:   { letter: "В", word: "враждебная",    many: "враждебные" },
  book:    { letter: "К", word: "из книги" }
};

/**
 * Точки шагов. gift — шаг выдан архетипом или расой. undo — последний купленный:
 * вернуть можно только его, шаги покупаются по порядку.
 */
export const advanceTrack = (level, granted, max) =>
  Array.from({ length: max }, (_, i) => ({
    on: i < level, gift: i < level && i < granted, undo: i === level - 1 && i >= granted
  }));

/**
 * Цена следующего шага и возврат за последний. На листе лежит накопленная сумма,
 * поэтому шаг стоит разницу с ней: ровно столько спишет обработчик покупки
 * (tabs/advance.mjs), даже если сумму до этого вписали руками.
 *
 * @param {object} o
 * @param {number} o.level       сколько шагов взято
 * @param {number} o.max         сколько их всего
 * @param {number} o.paid        сколько уже заплачено
 * @param {number} o.xp          свободный опыт
 * @param {(n:number)=>number} o.costOf  накопленная цена n шагов
 * @param {(sum:number)=>number} [o.discountOf]  скидка курсов Обучения с этой суммы
 */
export function nextStep({ level, max, paid, xp, costOf, discountOf = () => 0 }) {
  const refund = level > 0 ? Math.max(0, paid - costOf(level - 1)) : 0;
  if (level >= max) return { maxed: true, cant: false, price: 0, short: 0, refund };
  const sum   = costOf(level + 1);
  const price = Math.max(0, sum - discountOf(sum) - paid);
  return { maxed: false, cant: price > xp, price, short: Math.max(0, price - xp), refund };
}

const SEGMENTS = [
  ["char", "Характеристики", "spentChar"], ["skill", "Навыки", "spentSkills"],
  ["talent", "Таланты", "spentTalents"], ["psy", "Психосилы", "spentPsy"],
  ["tech", "Техночудеса", "spentTech"], ["elite", "Элитные архетипы", "spentElite"]
];

/** Полоса опыта: на что ушло и сколько свободно. Пустые статьи не показываем. */
export function xpBar(xp = {}) {
  const num = k => Number(xp?.[k]) || 0;
  return {
    total: num("total"), free: num("current"), freeShare: Math.max(0, num("current")), other: num("spentOther"),
    segments: SEGMENTS.map(([key, label, field]) => ({ key, label, value: num(field) })).filter(s => s.value > 0)
  };
}
