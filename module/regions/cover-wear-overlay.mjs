// module/regions/cover-wear-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вид зоны Укрытия по износу (макет п.4, «Верстай» Сергея 01.12).
//   - целое — как сейчас (ничего не рисуем);
//   - повреждено (AP < ½ исходного) — жёлтая пунктирная рамка #e0a030;
//   - разрушено (AP 0) — серая штриховка;
//   - наведение мыши на зону — подпись «🧱 Укрытие 7/16 AP» (Павеза — «не изнашивается»).
//  Состояние зоны считает Код: rules/cover-wear.mjs::coverZoneState({coverAp, coverApMax})
//  → {state:"intact"|"damaged"|"destroyed", ap, max, label}. Здесь только отрисовка.
//  Чисто визуальный оверлей, как круги аур (regions/aura-rings.mjs): каждый
//  клиент рисует сам, в БД ничего не пишет.
// ════════════════════════════════════════════════════════════════════════

import { COVER_TYPE } from "./cover.mjs";

export const WEAR_STYLES = {
  damaged:   { color: 0xe0a030, width: 3, dash: [12, 8] },
  destroyed: { color: 0x8a8a8a, width: 2, hatch: 14, fillAlpha: 0.18 }
};

/** Отрезки пунктира по замкнутому контуру points [x0,y0,x1,y1,…]. */
export function dashPolygon(points, [on, off]) {
  const out = [];
  const n = Math.floor((points?.length ?? 0) / 2);
  for (let i = 0; i < n; i++) {
    const x1 = points[2 * i], y1 = points[2 * i + 1];
    const x2 = points[2 * ((i + 1) % n)], y2 = points[2 * ((i + 1) % n) + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (!len) continue;
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    for (let s = 0; s < len; s += on + off) {
      const e = Math.min(len, s + on);
      out.push([x1 + ux * s, y1 + uy * s, x1 + ux * e, y1 + uy * e]);
    }
  }
  return out;
}

/** Подпись при наведении. */
export function coverHoverLabel(st) {
  if (!st) return "";
  return st.label || `🧱 Укрытие ${st.ap}/${st.max} AP`;
}

let _gfx = null, _tip = null, _zones = [], _stateFn = null;

function clear() {
  if (_gfx && !_gfx.destroyed) _gfx.destroy();
  if (_tip && !_tip.destroyed) _tip.destroy();
  _gfx = null; _tip = null; _zones = [];
}

async function stateFn() {
  if (_stateFn) return _stateFn;
  try { _stateFn = (await import("../rules/cover-wear.mjs")).coverZoneState ?? null; } catch { _stateFn = null; }
  return _stateFn;
}

/** Полная переотрисовка зон Укрытия текущей сцены. */
export async function redrawCoverWear() {
  const fn = await stateFn();
  clear();
  if (!fn || !canvas?.ready || !canvas.scene) return;
  const g = new PIXI.Graphics();
  g.eventMode = "none";
  for (const region of canvas.scene.regions?.contents ?? []) {
    const beh = region.behaviors?.find(b => b.type === COVER_TYPE && !b.disabled);
    if (!beh) continue;
    const st = fn(beh.system ?? {});
    const polys = region.polygons ?? [];
    _zones.push({ polys, st });
    const style = WEAR_STYLES[st?.state];
    if (!style) continue;
    for (const poly of polys) {
      if (style.dash) {
        g.lineStyle(style.width, style.color, 1);
        for (const s of dashPolygon(poly.points, style.dash)) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
      } else {
        g.lineStyle(0);
        g.beginFill(style.color, style.fillAlpha); g.drawPolygon(poly); g.endFill();
        const hatch = new PIXI.Graphics();
        const mask = new PIXI.Graphics();
        mask.beginFill(0xffffff); mask.drawPolygon(poly); mask.endFill();
        const b = poly.getBounds();
        hatch.lineStyle(style.width, style.color, 0.8);
        for (let d = -b.height; d < b.width; d += style.hatch) {
          hatch.moveTo(b.x + d, b.y + b.height); hatch.lineTo(b.x + d + b.height, b.y);
        }
        hatch.mask = mask;
        g.addChild(mask, hatch);
      }
    }
  }
  canvas.interface.addChild(g);
  _gfx = g;
}

/** Подпись под курсором, пока он над зоной Укрытия. */
function onPointerMove(ev) {
  if (!_zones.length || !canvas?.ready) return;
  const p = ev?.getLocalPosition ? ev.getLocalPosition(canvas.stage) : canvas.mousePosition;
  if (!p) return;
  const hit = _zones.find(z => z.polys.some(poly => poly.contains(p.x, p.y)));
  if (!hit) { if (_tip) _tip.visible = false; return; }
  if (!_tip || _tip.destroyed) {
    _tip = new PIXI.Text("", { fontFamily: "Signika", fontSize: 18, fill: 0xffffff, stroke: 0x000000, strokeThickness: 4 });
    _tip.eventMode = "none";
    canvas.interface.addChild(_tip);
  }
  _tip.text = coverHoverLabel(hit.st);
  _tip.position.set(p.x + 16, p.y + 16);
  _tip.visible = true;
}

/** Хуки — из init (warhammer-dbc.mjs). */
export function initCoverWearOverlay() {
  const redraw = foundry.utils.debounce(() => { redrawCoverWear(); }, 50);
  Hooks.on("canvasReady", () => {
    redraw();
    canvas.stage?.off?.("pointermove", onPointerMove);
    canvas.stage?.on?.("pointermove", onPointerMove);
  });
  Hooks.on("canvasTearDown", clear);
  for (const h of ["createRegion", "updateRegion", "deleteRegion", "createRegionBehavior", "updateRegionBehavior", "deleteRegionBehavior"]) {
    Hooks.on(h, redraw);
  }
}
