// module/regions/wall-barrier-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вид особых стен на сцене (макет «Сквозь стены» v2, вариант Б — Сергей 01.12).
//
//  - ГМу в слое Стен: Золотая Стена (warpBarrier) — сплошное золото со
//    свечением; Освящённая / психическая преграда (sacredBarrier) — светлый
//    бело-золотой пунктир. Остальные стены как есть.
//  - Игроку: пока у его контролируемого токена способ движения «Сквозь стены»,
//    подсвечиваются только стены, которые ЕГО источник не пройдёт. Какой
//    источник что останавливает — решает Код (rules/wall-pass.mjs::wallPassInfo,
//    поле blockedBy), здесь логика не дублируется.
//
//  Чисто визуальный оверлей, как круги аур (regions/aura-rings.mjs): каждый
//  клиент рисует сам из синхронных документов, в БД ничего не пишет.
// ════════════════════════════════════════════════════════════════════════

import { WALL_PASS_ACTION, SACRED_WALL_FLAG, WARP_WALL_FLAG, wallPassInfo } from "../rules/wall-pass.mjs";

const NS = "warhammer-dbc";

/** Вид линии по пометке стены. */
export const BARRIER_STYLES = {
  [WARP_WALL_FLAG]:   { color: 0xf2c94c, width: 5, alpha: 1, glow: true,  dash: null },
  [SACRED_WALL_FLAG]: { color: 0xfff6d0, width: 4, alpha: 1, glow: false, dash: [14, 10] }
};

/** Пометка стены (флаг из flags[NS]): Золотая важнее освящённой. */
export function barrierFlagOf(flags) {
  const f = flags ?? {};
  if (f[WARP_WALL_FLAG]) return WARP_WALL_FLAG;
  if (f[SACRED_WALL_FLAG]) return SACRED_WALL_FLAG;
  return null;
}

/**
 * Какие стены рисовать. walls — [{ id, c, flags }] (flags — флаги системы).
 * ГМ в слое Стен видит все помеченные; игрок — только те, что останавливают
 * источник его токена в режиме «Сквозь стены» (blockedBy из wallPassInfo).
 * @param {{gmLayer:boolean, blockedBy:(string|null)[], walls:object[]}} p
 * @returns {{c:number[], flag:string}[]}
 */
export function barrierWallsToDraw({ gmLayer = false, blockedBy = [], walls = [] } = {}) {
  const want = new Set((blockedBy ?? []).filter(Boolean));
  const out = [];
  for (const w of walls ?? []) {
    if (!Array.isArray(w?.c) || w.c.length < 4) continue;
    const f = w.flags ?? {};
    for (const flag of [WARP_WALL_FLAG, SACRED_WALL_FLAG]) {
      if (!f[flag]) continue;
      if (gmLayer || want.has(flag)) { out.push({ c: w.c, flag }); break; }
    }
  }
  return out;
}

/** Отрезки пунктира [x1,y1,x2,y2] вдоль стены c. */
export function dashSegments(c, [on, off]) {
  const [x1, y1, x2, y2] = c;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (!len || !(on > 0)) return [[x1, y1, x2, y2]];
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len, out = [];
  for (let s = 0; s < len; s += on + (off || 0)) {
    const e = Math.min(len, s + on);
    out.push([x1 + ux * s, y1 + uy * s, x1 + ux * e, y1 + uy * e]);
  }
  return out;
}

let _gfx = null;

function clearOverlay() {
  if (_gfx && !_gfx.destroyed) _gfx.destroy();
  _gfx = null;
}

/** blockedBy источников у контролируемых токенов этого игрока в режиме «Сквозь стены». */
async function playerBlockedBy() {
  const tokens = (canvas?.tokens?.controlled ?? []).filter(t => t?.document?.movementAction === WALL_PASS_ACTION && t.actor?.isOwner);
  if (!tokens.length) return [];
  const { isItemActive } = await import("../apps/effects.mjs");
  return tokens.map(t => wallPassInfo(t.actor, isItemActive)?.blockedBy ?? null);
}

/** Полная переотрисовка для текущей сцены. */
export async function redrawWallBarriers() {
  clearOverlay();
  if (!canvas?.ready || !canvas.walls) return;
  const gmLayer = !!game.user?.isGM && !!canvas.walls.active;
  const blockedBy = gmLayer ? [] : await playerBlockedBy();
  if (!gmLayer && !blockedBy.some(Boolean)) return;
  const walls = canvas.walls.placeables.map(w => ({ c: w.document.c, flags: w.document.flags?.[NS] }));
  const list = barrierWallsToDraw({ gmLayer, blockedBy, walls });
  if (!list.length) return;
  clearOverlay(); // await выше: могла успеть другая перерисовка
  const g = new PIXI.Graphics();
  g.eventMode = "none";
  for (const { c, flag } of list) {
    const st = BARRIER_STYLES[flag];
    if (st.glow) {
      g.lineStyle(st.width * 3, st.color, 0.25);
      g.moveTo(c[0], c[1]); g.lineTo(c[2], c[3]);
    }
    g.lineStyle(st.width, st.color, st.alpha);
    for (const s of st.dash ? dashSegments(c, st.dash) : [c]) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
  }
  canvas.interface.addChild(g);
  _gfx = g;
}

/** Хуки — из init (warhammer-dbc.mjs). */
export function initWallBarrierOverlay() {
  const redraw = foundry.utils.debounce(() => { redrawWallBarriers(); }, 50);
  Hooks.on("canvasReady", redraw);
  Hooks.on("canvasTearDown", clearOverlay);
  Hooks.on("activateWallsLayer", redraw);
  Hooks.on("deactivateWallsLayer", redraw);
  for (const h of ["createWall", "updateWall", "deleteWall", "controlToken", "updateToken", "updateItem", "createItem", "deleteItem", "updateActor"]) {
    Hooks.on(h, redraw);
  }
}
