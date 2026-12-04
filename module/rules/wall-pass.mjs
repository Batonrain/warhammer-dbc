// module/rules/wall-pass.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Группа «Стены» (справка Аудита; решение Сергея 01.12: проход и зрение сквозь
//  стены делать, лазание и рытьё — за ГМом). Чистые правила без Foundry:
//  кто проходит сквозь стены сцены, на сколько видит сквозь них, и геометрия
//  «путь пересекает освящённую преграду». Движение и зрение в игре —
//  combat/wall-pass.mjs.
//
//  Проход (А) — у каждого источника свои исключения и свой след в стене:
//   - Бестелесный (core стр. 108): «способен проходить сквозь любые препятствия»;
//     останавливает только Золотая Стена (рунная вязь, стр. 433: «не позволяет
//     Бестелесным … что используют для бестелесности Варп, проходить сквозь эту
//     поверхность») — пометка стены warpBarrier. Следа не оставляет.
//   - Key To All Doors / Ключ от Всех Дверей (стр. 301, поддерживается):
//     препятствия «развеиваются как дым, оставляя дыры в форме его профиля»;
//     «не воздействует на … психические и освященные барьеры» — пометка
//     sacredBarrier. След — дыра шириной с токен.
//   - Psalm of the Opened Gates / Псалом Открытых Врат (стр. 377): «до конца Хода
//     проходить сквозь стены и прочие неподвижные преграды, оставляя за собой
//     прорезанные двери достаточного для себя размера». Исключений книга не даёт.
//     След — открытая дверь шириной с токен.
//
//  Зрение (Г), дальность в метрах:
//   - Sight Beyond Barriers (X) — X; Sonar Sense — 30; Soul-Seer — 10;
//   - True Sight (психосила, поддерживается) — PR×10 (эPR момента каста).
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { isIncorporealNow } from "./incorporeal.mjs";
import { sensesOf } from "./perception.mjs";

/** Способ движения токена «Сквозь стены» (CONFIG.Token.movement.actions). */
export const WALL_PASS_ACTION = "whPhase";
/** Пометка стены: освящённая/психическая преграда — не пропускает Ключ от Всех Дверей. */
export const SACRED_WALL_FLAG = "sacredBarrier";
/** Пометка стены: Золотая Стена — не пропускает Бестелесных (через Варп). */
export const WARP_WALL_FLAG = "warpBarrier";
/** Режим обнаружения «сквозь стены» (CONFIG.Canvas.detectionModes). */
export const SEE_THROUGH_MODE = "whSeeThroughWalls";

const named = (actor, types, ...names) =>
  [...(actor?.items ?? [])].filter(i => types.includes(i?.type) && names.some(n => itemHasName(i, n)));

const defaultActive = item => !!(item?.system?.isSustained || item?.system?.sustained);

/**
 * Источник прохода сквозь стены: { key, label, blockedBy, leaves } или null.
 * blockedBy — пометка стены, которая его останавливает (или null); leaves —
 * что остаётся в стене после прохода: "hole" | "door" | null.
 * @param {(item:object)=>boolean} [isActive] apps/effects.mjs::isItemActive (поддержание/срок)
 */
export function wallPassInfo(actor, isActive = defaultActive) {
  if (!actor) return null;
  if (isIncorporealNow(actor)) return { key: "incorporeal", label: "Бестелесность", blockedBy: WARP_WALL_FLAG, leaves: null };
  if (named(actor, ["psychicPower"], "Key To All Doors", "Ключ от Всех Дверей").some(isActive)) {
    return { key: "keyToAllDoors", label: "Ключ от Всех Дверей", blockedBy: SACRED_WALL_FLAG, leaves: "hole" };
  }
  if (named(actor, ["techPower"], "Psalm of the Opened Gates", "Псалом Открытых Врат").some(isActive)) {
    return { key: "openedGates", label: "Псалом Открытых Врат", blockedBy: null, leaves: "door" };
  }
  return null;
}

/** Подпись источника прохода сквозь стены, или "". */
export const wallPassSource = (actor, isActive = defaultActive) => wallPassInfo(actor, isActive)?.label ?? "";

/**
 * Дальность зрения сквозь стены, м (0 — нет). Берётся наибольшая из источников.
 * @param {(item:object)=>boolean} [isActive]
 */
export function seeThroughRange(actor, isActive = defaultActive) {
  if (!actor) return 0;
  // Взор сквозь Преграды (живой рейтинг: формула «perv» у Глаз Хаоса) и Сонар (в т.ч.
  // выданный возможностью) — тем же расчётом чувств, что зрение системы (rules/perception.mjs).
  const senses = sensesOf(actor);
  const ranges = [Number(senses.barrier) || 0, Number(senses.sonar) || 0];
  if (named(actor, ["mutation", "trait"], "Soul-Seer", "Душевидец").length) ranges.push(10);
  for (const p of named(actor, ["psychicPower"], "True Sight", "Истинное Зрение").filter(isActive)) {
    ranges.push(10 * Math.max(1, Number(p.system?.sustainedEpr) || 1));
  }
  return Math.max(0, ...ranges);
}

/** Пересекаются ли отрезки ab и cd (касание концами — тоже пересечение). */
function segmentsIntersect(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const on = (p, q, r) => Math.min(p.x, q.x) <= r.x && r.x <= Math.max(p.x, q.x) && Math.min(p.y, q.y) <= r.y && r.y <= Math.max(p.y, q.y);
  return (d1 === 0 && on(c, d, a)) || (d2 === 0 && on(c, d, b)) || (d3 === 0 && on(a, b, c)) || (d4 === 0 && on(a, b, d));
}

/** Точка пересечения отрезков ab и cd (или null, если не пересекаются). */
function intersection(a, b, c, d) {
  if (!segmentsIntersect(a, b, c, d)) return null;
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (!den) return { x: c.x, y: c.y };
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

/**
 * Стены, которые пересекает путь: [{ wall, point }]. points — центры токена,
 * walls — [{ id, c:[x1,y1,x2,y2], flags:{...} }]; filter — какие стены считать.
 */
export function wallsCrossed(points, walls, filter = () => true) {
  const out = [];
  const list = (walls ?? []).filter(w => Array.isArray(w?.c) && w.c.length >= 4 && filter(w));
  for (let i = 1; i < (points?.length ?? 0); i++) {
    for (const w of list) {
      const p = intersection(points[i - 1], points[i], { x: w.c[0], y: w.c[1] }, { x: w.c[2], y: w.c[3] });
      if (p && !out.some(o => o.wall === w)) out.push({ wall: w, point: p });
    }
  }
  return out;
}

/**
 * Первая стена на пути с этой пометкой (флаг в w.flags), или null. Открытая дверь
 * (w.open) — уже проход, а не стена: проём, прорезанный в Золотой Стене (дверь
 * Псалма копирует пометки стены), Бестелесного не останавливает (замечание QA 01.12).
 */
export function barrierOnPath(points, walls, flag) {
  if (!flag) return null;
  return wallsCrossed(points, walls, w => !!w.flags?.[flag] && !w.open)[0]?.wall ?? null;
}

/** Совместимость: освящённая стена на пути (w.sacred или флаг sacredBarrier). */
export function sacredWallOnPath(points, walls) {
  return wallsCrossed(points, walls, w => !!(w.sacred || w.flags?.[SACRED_WALL_FLAG]))[0]?.wall ?? null;
}

/**
 * Разрез стены c=[x1,y1,x2,y2] в точке p проёмом ширины width (пиксели):
 * { pieces: [c…] — остатки стены, gap: c — проём }. Стена короче проёма — без остатков.
 */
export function cutWallPlan(c, p, width) {
  const [x1, y1, x2, y2] = c.map(Number);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (!len) return { pieces: [], gap: [x1, y1, x2, y2] };
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const t = Math.max(0, Math.min(len, (p.x - x1) * ux + (p.y - y1) * uy));
  const h = Math.max(1, Number(width) || 0) / 2;
  const a = Math.max(0, t - h), b = Math.min(len, t + h);
  const at = s => [Math.round(x1 + ux * s), Math.round(y1 + uy * s)];
  const pieces = [];
  if (a > 1) pieces.push([x1, y1, ...at(a)]);
  if (len - b > 1) pieces.push([...at(b), x2, y2]);
  return { pieces, gap: [...at(a), ...at(b)] };
}
