// module/rules/linger-escape.mjs
// Выход из шаблона «Остаётся» (core стр. 169, Linger): если шаблон наносит
// E(Fl) или C Dmg, персонаж, который вошёл в него, но закончил движение больше
// чем наполовину вне шаблона, или стоит в шаблоне, накрывающем не больше
// половины его базы, может отменить попадание как от Спрея с +20, а при Провале
// ещё и Уклониться. Чистые функции: решение и замер доли базы под шаблоном.

/** Бонус к тесту отмены попадания (Acrobatics A+0) при выходе из зоны. */
export const LINGER_ESCAPE_BONUS = 20;

/** Можно ли «перепрыгнуть» зону: огонь E(Fl) или химия C. */
export function lingerEscapeAllowed(damageData = {}) {
  const type = damageData.damageType, sub = damageData.damageSubtype;
  return (type === "energy" && sub === "flame") || type === "chemical";
}

/**
 * Точки, равномерно покрывающие круглую базу: центр, кольцо 8 точек на ½ радиуса
 * и кольцо 12 точек у края — доля точек внутри шаблона ≈ доля площади базы.
 */
export function baseAreaPoints(center, radius) {
  const pts = [{ x: center.x, y: center.y }];
  for (const [n, k] of [[8, 0.5], [12, 0.9]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push({ x: center.x + radius * k * Math.cos(a), y: center.y + radius * k * Math.sin(a) });
    }
  }
  return pts;
}

/** Доля базы под шаблоном: inside(point) → true/false. */
export function coveredShare(points, inside) {
  if (!points.length) return 0;
  return points.filter(p => inside(p)).length / points.length;
}

/** Не больше половины базы под шаблоном — выйти можно. */
export const canStepOut = share => share <= 0.5;
