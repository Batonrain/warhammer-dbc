// module/rules/infrasong.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Инфрапеснь (пачка Ж, Техночудеса стр. 376–392): «все персонажи в пределах
//  дальности (I×2 м) получают штраф –3×I.b» —
//   • Обряд Ужаса — на встречные тесты против Страха, Подавления, Паники от
//     Горения, Запугивания и Допроса → область «morale» (сам, в Пороге);
//   • Обряд Трепета — на встречные тесты против социальных взаимодействий,
//     контроля разума и Одержимости → галочка во встречных тестах (условие —
//     против чего тест — видит стол).
//  «Персонажи с Имплантами Механикум слышат эту песнь и иммунны»; сам
//  техножрец — тоже. Источник «infrasong» (sources.mjs) находит поющих на
//  сцене; здесь — чистый перевод в правила. Направленная песнь («исключая
//  сектора» за 1 ⚙) — решает ГМ.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

export const INFRASONG = {
  "Rite of Dread": { label: "Обряд Ужаса", target: "morale", auto: true },
  "Rite of Awe":   { label: "Обряд Трепета", target: "opposed", auto: false }
};

/** Какая песнь у Техночуда (или null). */
export function infrasongOf(item) {
  if (item?.type !== "techPower") return null;
  const key = Object.keys(INFRASONG).find(k => itemHasName(item, k));
  return key ? { key, ...INFRASONG[key] } : null;
}

/** Иммунен ли слушатель (Импланты Механикум). */
export function infrasongImmune(actor) {
  return [...(actor?.items ?? [])].some(i => itemHasName(i, "Mechanicum Implants"));
}

/**
 * Правила слушателю. emitters — [{ key, ib, singer, distance, range }] (distance и
 * range в метрах); слышит песнь, если distance ≤ range.
 */
export function infrasongRules(actor, emitters = []) {
  if (!emitters.length || infrasongImmune(actor)) return [];
  const out = [];
  for (const e of emitters) {
    const cfg = INFRASONG[e.key];
    if (!cfg || !(Number(e.distance) <= Number(e.range))) continue;
    const value = -3 * Math.max(0, Number(e.ib) || 0);
    if (!value) continue;
    const label = `${cfg.label} (${e.singer}): −3×I.b`;
    out.push({ id: `infrasong.${e.key}.${e.singer}`, label, when: {},
      effects: [{ kind: "rollBonus", target: cfg.target, value, ...(cfg.auto ? { auto: true } : {}), label }] });
  }
  return out;
}
