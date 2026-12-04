// module/rules/calculus-logi.mjs
// ════════════════════════════════════════════════════════════════════════
//  Calculus Logi / Калькулюс Логи (Таланты Механикума гл. 3; Sahara 3-cc96,
//  596-r10) — чистая часть. [книга] «…способен невероятно быстро
//  подсчитывать вещи в поле зрения и проводить сложные вычисления в уме».
//  Переброс Logic — запись Конструктора kind:"reroll" на Таланте.
//
//  Подсчёт: токены сцены в поле зрения токена персонажа (дальность и сектор
//  обзора — rules/vision-target.mjs::isTokenInSight), по отношению к нему:
//  союзники, враги, прочие. Невидимые (скрытые ГМом) не считаются.
//  Обвязка и кнопка — module/combat/calculus-logi.mjs.
// ════════════════════════════════════════════════════════════════════════

import { isTokenInSight } from "./vision-target.mjs";
import { tokenRelationship } from "./token-distance.mjs";

/**
 * @param {object} observer TokenDocument-подобный (x, y, width, height, rotation, sight, disposition)
 * @param {object[]} docs   остальные токены сцены (вкл. hidden)
 * @param {{size:number, distance:number}} grid
 * @param {{visible?:(doc:object)=>boolean}} [opts] доп. фильтр видимости (зрение клиента)
 * @returns {{ally:object[], enemy:object[], neutral:object[], total:number}}
 */
export function countInSight(observer, docs, grid, { visible = null } = {}) {
  const out = { ally: [], enemy: [], neutral: [], total: 0 };
  if (!observer) return out;
  for (const d of docs ?? []) {
    if (!d || d === observer || (observer.id && d.id === observer.id)) continue;
    if (d.hidden) continue;
    if (visible && !visible(d)) continue;
    if (!isTokenInSight(observer, d, grid)) continue;
    out[tokenRelationship(observer.disposition, d.disposition)].push(d);
    out.total++;
  }
  return out;
}

/** Имена по группам: «Культист ×3, Рапторы ×2». */
export function groupNames(docs) {
  const counts = new Map();
  for (const d of docs ?? []) {
    const n = String(d?.name ?? "?");
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  return [...counts.entries()].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", ");
}
