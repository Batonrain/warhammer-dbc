// module/regions/linger-special.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Особые зоны «Остаётся» (Linger «?/Y», сверка Основной книги, пачка 2,
//  хвост 04.12.2026). Чистые решения без Foundry; обвязка — linger-zone.mjs.
//
//  Linger «?» — книга не даёт числа Раундов: зона живёт, пока её не уберёт
//  собственное правило оружия. Таких оружий два:
//
//  • Вихревая граната (Vortex, стр. 187): «Взрыв остаётся на поле боя и
//    продолжает смещаться, пока кубики направления и дистанции смещения не
//    выдадут одинаковые значения, после чего портал схлопывается». Смещение —
//    1d10 м по розе 1d8, совпасть числа могут только на 1–8. Всё, что попало
//    под портал, «уничтожается и выбрасывается в Варп»; крупных существ,
//    машины и здания ГМ решает сам — поэтому попадание даёт карточку с
//    кнопкой ГМа, а не смерть сразу.
//  • Нанитовый Репликатор (стр. 188): «Взрыв после смещения увеличивает свой
//    радиус на 1. Когда его радиус достигает 5, он разделяется на два шаблона
//    радиусом 2, после чего второй смещается ещё раз». Оператор снимает все
//    шаблоны полным действием и тестом Tech-Use −30; шаблон, получивший
//    E(Fl) урон, выгорает (кнопка ГМа «Выжечь»).
// ═══════════════════════════════════════════════════════════════════════════

/** Рейтинг Linger «?» — бессрочная зона (снимает её правило самого оружия). */
export const LINGER_ENDLESS = "?";

/** Режимы особых зон: пусто — обычная зона «Остаётся». */
// gas — облако газа без урона (Газовая Бомба, стр. 188): попадание зоны — кнопки Toxic & Co. по вошедшему.
export const LINGER_MODES = Object.freeze({ vortex: "vortex", nanite: "nanite", gas: "gas" });

/** Радиус, на котором наниты делятся, и радиус каждой из половин (стр. 188). */
export const NANITE_SPLIT_AT = 5;
export const NANITE_SPLIT_RADIUS = 2;

/** Модификатор теста Tech-Use на отключение нанитов (стр. 188). */
export const NANITE_DEACTIVATE_MOD = -30;

/** Рейтинг Linger «?»: бессрочная зона. */
export function isEndlessLinger(r) {
  return typeof r === "string" && r.trim() === LINGER_ENDLESS;
}

/**
 * Шаг Вихря в начале Хода бросившего: d8 — направление по розе, d10 — метры.
 * @returns {{collapse: boolean, meters: number, roseIndex: number}}
 */
export function vortexStep(d8, d10) {
  const dir = Math.trunc(Number(d8)) || 1;
  const dist = Math.trunc(Number(d10)) || 0;
  return { collapse: dir === dist, meters: dist, roseIndex: Math.min(8, Math.max(1, dir)) - 1 };
}

/**
 * Рост нанитов после смещения: радиус +1; дошёл до 5 — два шаблона по 2 м.
 * @returns {{radius: number, split: boolean}}
 */
export function naniteGrowth(radius) {
  const next = (Number(radius) || 0) + 1;
  return next >= NANITE_SPLIT_AT ? { radius: NANITE_SPLIT_RADIUS, split: true } : { radius: next, split: false };
}

/** Режим зоны из записи свойства Linger: только известные значения. */
export function lingerModeOf(entry) {
  const m = String(entry?.mode ?? "").trim();
  return Object.values(LINGER_MODES).includes(m) ? m : "";
}
