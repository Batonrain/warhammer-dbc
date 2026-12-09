// module/rules/base-passage.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Проходить через Базы врагов просто так нельзя» (книга, стр. 30; core-12-m
//  п.11.4). Путь центра токена (отрезки между точками пути) не должен заходить
//  ВНУТРЬ прямоугольника Базы враждебного токена — касание края разрешено
//  (встать в контакт можно). Чистая геометрия, без Foundry.
// ════════════════════════════════════════════════════════════════════════════

/**
 * Заходит ли отрезок a→b внутрь прямоугольника rect {x, y, w, h} (пиксели).
 * Граница не считается: rect сжимается на eps, чтобы путь вдоль края и до
 * края (контакт Баз) проходил.
 */
export function segmentEntersRect(a, b, rect, eps = 1) {
  const x0 = rect.x + eps, y0 = rect.y + eps, x1 = rect.x + rect.w - eps, y1 = rect.y + rect.h - eps;
  if (x1 <= x0 || y1 <= y0) return false;
  // Liang–Barsky: отсечение отрезка прямоугольником.
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 < t1;
}

/** Первая База, через которую проходит путь (список точек центра), или null. */
export function pathCrossesBase(points, rects) {
  for (let i = 1; i < (points?.length ?? 0); i++) {
    for (const r of rects ?? []) if (segmentEntersRect(points[i - 1], points[i], r)) return r;
  }
  return null;
}

/**
 * «Другая цель на пути» (Гусар, Сабля — Верховая Атака; 591-r0): подходит ли
 * База rect {x, y, w, h} к ломаному пути points ближе, чем reach (пиксели).
 * Прямоугольник расширяется на reach, и путь должен его задеть (углы
 * квадратные — как у клеток сетки).
 */
export function rectNearPath(points, rect, reach = 0) {
  const r = Math.max(0, Number(reach) || 0);
  const grown = { x: rect.x - r, y: rect.y - r, w: rect.w + 2 * r, h: rect.h + 2 * r };
  for (let i = 1; i < (points?.length ?? 0); i++) {
    if (segmentEntersRect(points[i - 1], points[i], grown, 0)) return true;
  }
  return false;
}
