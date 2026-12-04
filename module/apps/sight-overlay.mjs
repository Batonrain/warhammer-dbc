// module/apps/sight-overlay.mjs
// ════════════════════════════════════════════════════════════════════════════
//  МАСКИ «ИНФОЗРЕНИЕ» И «ВАРП-ЗРЕНИЕ» (UI, макет v2, одобрен Сергеем 29.11).
//
//  Только у самого игрока (клиентская): слой поверх доски, клики проходят
//  сквозь (как .wh-veil-fx у Завесы), плашка сверху по центру с ✕, ореолы
//  вокруг фишек на канвасе.
//    Инфозрение — зелёный когитаторный тон, полосы развёртки; ореол — кольца
//      из бегущих 0 и 1 (стиль Б), ступень I–IV (rules/sight-tiers.mjs).
//    Варп-зрение — тёмно-фиолетовая виньетка, течения; ореол — туман #c58cff,
//      Белый Шум — серая рябь без ступени. Рунический Скан — размыто.
//  Кольца I–II неподвижны, III–IV вращаются и мерцают (мир медленный).
//
//  Когда маска включается:
//    • сама, по метке актора игрока (переживает F5 — метка лежит на акторе):
//        flags.warhammer-dbc.unseenDetectedUntilNextTurn → Инфозрение,
//        flags.warhammer-dbc.psySenseUntilNextTurn       → Варп-зрение;
//      метку ставит и снимает логика (Код), снятие гасит маску;
//    • вручную — кнопки «👁 Инфозрение» (ТЕХ) и «👁 Варп-зрение» (ПСИ);
//      ручной режим помнится в браузере до выключения.
//  У ГМа маска сама не включается (он владеет всеми), только кнопкой.
//
//  VFX — через Sequencer + JB2A, только если оба модуля активны; иначе молча.
//
//  Публичное API: toggleSightMask, setSightMask, isSightMaskOn,
//  refreshSightMask, canInfosight, canWarpSight, playScanPulse,
//  playCodeBolt, playWarpWave.
// ════════════════════════════════════════════════════════════════════════════

import { infoTier, warpTier, haloSpec, ROMAN, warpBlurred } from "../rules/sight-tiers.mjs";
export { canInfosight, canWarpSight } from "../rules/sight-tiers.mjs";

const SYS = "warhammer-dbc";
export const INFO_FLAG = "unseenDetectedUntilNextTurn";
export const PSY_FLAG = "psySenseUntilNextTurn";

const COLORS = {
  info: { ring: 0x78ffbe, label: 0xd6ffe9, box: 0x0a1c12 },
  warp: { ring: 0xc58cff, label: 0xf0e0ff, box: 0x1a0a28 },
  noise: { ring: 0x9a9a9a }
};

// ── Ручной режим (помнится в браузере) ─────────────────────────────────────

const storeKey = () => `wdbc-sight-manual:${game.world?.id ?? ""}`;
function loadManual() {
  try { return JSON.parse(localStorage.getItem(storeKey()) || "null"); } catch { return null; }
}
function saveManual(v) {
  try { v ? localStorage.setItem(storeKey(), JSON.stringify(v)) : localStorage.removeItem(storeKey()); } catch { /* приватное окно */ }
}

// ── Маска (DOM-слой) ────────────────────────────────────────────────────────

class SightOverlay {
  constructor() {
    this.el = null;
    this.mode = null;          // "info" | "warp" | null
    this.reason = null;        // "auto" | "manual"
    this.blurred = false;
    this.dismissed = new Set(); // авто-метки, закрытые ✕ (до смены метки)
    this.halos = null;         // PIXI.Container на канвасе
    this.textures = null;
    this._tick = this._tick.bind(this);
    this._t = 0;
    this._flick = 0;
  }

  _ensureEl() {
    if (this.el) return;
    const el = document.createElement("div");
    el.className = "wh-sight-fx";
    el.innerHTML = `<div class="wh-sight-tint"></div><div class="wh-sight-lines"></div>
      <div class="wh-sight-plate"><span class="wh-sight-plate-text"></span>
      <button type="button" class="wh-sight-close" title="Выключить маску">✕</button></div>`;
    el.querySelector(".wh-sight-close").addEventListener("click", () => this.close());
    document.body.appendChild(el);
    this.el = el;
  }

  show(mode, { reason = "manual", blurred = false } = {}) {
    this._ensureEl();
    this.mode = mode; this.reason = reason; this.blurred = !!blurred;
    this.el.className = `wh-sight-fx mode-${mode}${this.blurred ? " is-blurred" : ""}`;
    const title = mode === "info" ? "👁 ИНФОЗРЕНИЕ" : "👁 ВАРП-ЗРЕНИЕ";
    const when = reason === "auto" ? "до начала вашего Хода" : "вручную";
    this.el.querySelector(".wh-sight-plate-text").textContent =
      `${title} · ${when}${this.blurred ? " · размыто" : ""}`;
    this.drawHalos();
    document.querySelectorAll(".sight-toggle-btn").forEach(b =>
      b.classList.toggle("active", b.dataset.sight === mode));
  }

  hide() {
    if (this.el) { this.el.remove(); this.el = null; }
    this.mode = null; this.reason = null; this.blurred = false;
    this.clearHalos();
    document.querySelectorAll(".sight-toggle-btn.active").forEach(b => b.classList.remove("active"));
  }

  /** ✕ на плашке: ручной режим выключается, авто — прячется до смены метки. */
  close() {
    if (this.reason === "manual") saveManual(null);
    else for (const k of autoKeys()) this.dismissed.add(k);
    this.hide();
    refreshSightMask();
  }

  // ── Ореолы на канвасе ────────────────────────────────────────────────────

  _glyphs() {
    if (this.textures) return this.textures;
    const make = (ch, color) => {
      const t = new PIXI.Text(ch, { fontFamily: "Consolas, 'Lucida Console', monospace", fontSize: 13, fontWeight: "bold", fill: color });
      return canvas.app.renderer.generateTexture(t);
    };
    this.textures = {
      info: [make("0", COLORS.info.ring), make("1", COLORS.info.ring)],
      warp: [make("0", COLORS.warp.ring), make("1", COLORS.warp.ring)]
    };
    return this.textures;
  }

  clearHalos() {
    if (canvas?.app?.ticker) canvas.app.ticker.remove(this._tick);
    if (this.halos) { this.halos.destroy({ children: true }); this.halos = null; }
  }

  drawHalos() {
    this.clearHalos();
    if (!this.mode || !canvas?.ready) return;
    const parent = canvas.interface ?? canvas.stage;
    this.halos = parent.addChild(new PIXI.Container());
    this.halos.eventMode = "none";
    if (this.blurred && PIXI.BlurFilter) this.halos.filters = [new PIXI.BlurFilter(5)];
    for (const token of canvas.tokens?.placeables ?? []) {
      if (!token.visible || !token.actor) continue;
      const g = this.mode === "info" ? this._infoHalo(token) : this._warpHalo(token);
      if (g) { g.wdbcToken = token; this.halos.addChild(g); this._place(g); }
    }
    if (this.halos.children.length) canvas.app.ticker.add(this._tick);
  }

  _place(g) {
    const c = g.wdbcToken?.center;
    if (c) g.position.set(c.x, c.y);
  }

  _baseRadius(token) { return Math.max(token.w, token.h) / 2 + 10; }

  _label(tier, colors, r) {
    const box = new PIXI.Container();
    const txt = new PIXI.Text(ROMAN[tier], { fontFamily: "Consolas, monospace", fontSize: 14, fontWeight: "bold", fill: colors.label });
    const w = txt.width + 10, h = txt.height + 4;
    const bg = new PIXI.Graphics();
    bg.lineStyle(1.5, colors.ring, 1).beginFill(colors.box, 0.85).drawRoundedRect(0, 0, w, h, 3).endFill();
    txt.position.set(5, 2);
    box.addChild(bg, txt);
    box.position.set(r * 0.72, -r * 0.72 - h);
    return box;
  }

  _infoHalo(token) {
    const tier = infoTier(token.actor);
    if (!tier) return null;
    const spec = haloSpec(tier);
    const [t0, t1] = this._glyphs().info;
    const g = new PIXI.Container();
    g.wdbcAnimated = spec.animated;
    const r0 = this._baseRadius(token);
    if (spec.backGlow) {
      const glow = new PIXI.Graphics();
      glow.beginFill(COLORS.info.ring, 0.14).drawCircle(0, 0, r0 + 12 * spec.rings).endFill();
      g.addChild(glow);
    }
    g.wdbcRings = [];
    for (let k = 0; k < spec.rings; k++) {
      const r = r0 + k * 12;
      const ring = new PIXI.Container();
      const n = Math.max(12, Math.floor((2 * Math.PI * r) / 10));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const s = new PIXI.Sprite(Math.random() < 0.5 ? t0 : t1);
        s.anchor.set(0.5);
        s.position.set(Math.cos(a) * r, Math.sin(a) * r);
        s.rotation = a + Math.PI / 2;
        s.alpha = 0.55 + 0.45 * (tier / 4);
        ring.addChild(s);
      }
      ring.wdbcDir = k % 2 ? -1 : 1;
      g.wdbcRings.push(ring);
      g.addChild(ring);
    }
    if (!this.blurred) g.addChild(this._label(tier, COLORS.info, r0 + 12 * (spec.rings - 1)));
    g.wdbcGlyphs = [t0, t1];
    return g;
  }

  _warpHalo(token) {
    const tier = warpTier(token.actor);
    if (!tier) return null;
    const g = new PIXI.Container();
    const r0 = this._baseRadius(token);
    if (tier === "noise") {
      const dots = new PIXI.Graphics();
      g.addChild(dots);
      g.wdbcNoise = { gfx: dots, r: r0 };
      this._drawNoise(g.wdbcNoise);
      return g;
    }
    const spec = haloSpec(tier);
    const fog = new PIXI.Graphics();
    for (let k = 0; k < spec.rings; k++) {
      fog.lineStyle(7 - k, COLORS.warp.ring, 0.35 + 0.1 * tier).drawCircle(0, 0, r0 + k * 12);
    }
    if (spec.backGlow) fog.beginFill(COLORS.warp.ring, 0.16).drawCircle(0, 0, r0 + 12 * spec.rings).endFill();
    if (PIXI.BlurFilter) fog.filters = [new PIXI.BlurFilter(3)];
    g.addChild(fog);
    g.wdbcPulse = spec.animated ? fog : null;
    // Тот же стиль Б, что у Инфозрения, — редкие 0/1 по внешнему кольцу.
    const [t0, t1] = this._glyphs().warp;
    const ring = new PIXI.Container();
    const r = r0 + 12 * (spec.rings - 1);
    const n = Math.max(8, Math.floor((2 * Math.PI * r) / 22));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = new PIXI.Sprite(Math.random() < 0.5 ? t0 : t1);
      s.anchor.set(0.5); s.position.set(Math.cos(a) * r, Math.sin(a) * r); s.rotation = a + Math.PI / 2; s.alpha = 0.7;
      ring.addChild(s);
    }
    ring.wdbcDir = -1;
    g.wdbcRings = [ring];
    g.wdbcAnimated = spec.animated;
    g.wdbcGlyphs = [t0, t1];
    g.addChild(ring);
    if (!this.blurred) g.addChild(this._label(tier, COLORS.warp, r));
    return g;
  }

  _drawNoise(n) {
    n.gfx.clear();
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = n.r + (Math.random() - 0.5) * 14;
      n.gfx.beginFill(COLORS.noise.ring, 0.3 + Math.random() * 0.5).drawRect(Math.cos(a) * rr, Math.sin(a) * rr, 2.5, 2.5).endFill();
    }
  }

  _tick() {
    if (!this.halos) return;
    const dt = canvas.app.ticker.deltaMS / 1000;
    this._t += dt; this._flick += dt;
    const flick = this._flick > 0.35;
    if (flick) this._flick = 0;
    for (const g of this.halos.children) {
      this._place(g);
      if (g.wdbcNoise && flick) this._drawNoise(g.wdbcNoise);
      if (!g.wdbcAnimated) continue;
      for (const ring of g.wdbcRings ?? []) ring.rotation += ring.wdbcDir * dt * 0.35;
      if (g.wdbcPulse) g.wdbcPulse.alpha = 0.75 + 0.25 * Math.sin(this._t * 2.2);
      if (flick && g.wdbcGlyphs) {
        for (const ring of g.wdbcRings ?? []) {
          for (let i = 0; i < 3; i++) {
            const s = ring.children[Math.floor(Math.random() * ring.children.length)];
            if (s) s.texture = s.texture === g.wdbcGlyphs[0] ? g.wdbcGlyphs[1] : g.wdbcGlyphs[0];
          }
        }
      }
    }
  }
}

const _overlay = new SightOverlay();

// ── Авто-режим по меткам акторов игрока ────────────────────────────────────

/** Акторы «этого игрока»: свой персонаж и свои фишки на сцене. У ГМа — никого. */
function myActors() {
  if (!game.user || game.user.isGM) return [];
  const set = new Set();
  if (game.user.character) set.add(game.user.character);
  for (const t of canvas?.tokens?.placeables ?? []) if (t.actor?.isOwner) set.add(t.actor);
  return [...set];
}

function autoState() {
  for (const a of myActors()) {
    const v = a.getFlag?.(SYS, INFO_FLAG);
    if (v) return { mode: "info", key: `${a.id}:info:${JSON.stringify(v)}`, blurred: false };
  }
  for (const a of myActors()) {
    const v = a.getFlag?.(SYS, PSY_FLAG);
    if (v) return { mode: "warp", key: `${a.id}:warp:${JSON.stringify(v)}`, blurred: false };
  }
  return null;
}
function autoKeys() { const s = autoState(); return s ? [s.key] : []; }

/** Пересчитать, какая маска должна гореть (ручная важнее авто). */
export function refreshSightMask() {
  try {
    const manual = loadManual();
    if (manual?.mode) { _overlay.show(manual.mode, { reason: "manual", blurred: manual.blurred }); return; }
    const auto = autoState();
    if (auto && !_overlay.dismissed.has(auto.key)) { _overlay.show(auto.mode, { reason: "auto", blurred: auto.blurred }); return; }
    _overlay.hide();
  } catch (e) { console.warn("Warhammer DBC | маска зрения:", e); }
}

/** Включить/выключить маску вручную (кнопки на листе). */
export function setSightMask(mode, on, actor = null) {
  if (on) saveManual({ mode, blurred: mode === "warp" && actor ? warpBlurred(actor) : false });
  else saveManual(null);
  refreshSightMask();
}

export function toggleSightMask(mode, actor = null) {
  const manual = loadManual();
  setSightMask(mode, !(manual?.mode === mode), actor);
}

export function isSightMaskOn(mode) {
  return _overlay.mode === mode;
}

// ── VFX (Sequencer + JB2A, иначе молча) ────────────────────────────────────

const JB2A = "modules/JB2A_DnD5e/Library/";
const FX = {
  pulse: `${JB2A}Generic/Template/Circle/OutPulse/OutPulse_01_Regular_BlueWhite_Burst_600x600.webm`,
  bolt: `${JB2A}Cantrip/Eldritch_Blast/EldritchBlast_01_Regular_Purple_30ft_1600x400.webm`
};

function seqReady() {
  return !!(game.modules?.get("sequencer")?.active && game.modules?.get("JB2A_DnD5e")?.active && globalThis.Sequence);
}
const tokenOf = x => x?.document ? x : (x?.getActiveTokens?.()[0] ?? null);

async function playFx(build) {
  if (!seqReady()) return;
  try { await build(new globalThis.Sequence()).play(); }
  catch (e) { console.warn("Warhammer DBC | VFX пропущен:", e); }
}

/** Зелёное кольцо-волна от сканирующего (видят все). */
export function playScanPulse(actorOrToken) {
  const t = tokenOf(actorOrToken); if (!t) return;
  return playFx(s => { s.effect().file(FX.pulse).atLocation(t).scaleToObject(3).filter("ColorMatrix", { hue: -60 }).opacity(0.85); return s; });
}

/** «Молния кода» от сканирующего к засечённому (видят все). */
export function playCodeBolt(from, to) {
  const a = tokenOf(from), b = tokenOf(to); if (!a || !b) return;
  return playFx(s => { s.effect().file(FX.bolt).atLocation(a).stretchTo(b).filter("ColorMatrix", { hue: -130 }); return s; });
}

/** Фиолетовая волна Варпа от манифестирующего; users — id засёкших (пусто — все). */
export function playWarpWave(actorOrToken, users = null) {
  const t = tokenOf(actorOrToken); if (!t) return;
  return playFx(s => {
    const e = s.effect().file(FX.pulse).atLocation(t).scaleToObject(3.5).filter("ColorMatrix", { hue: 80 }).opacity(0.85);
    if (Array.isArray(users) && users.length) e.forUsers(users);
    return s;
  });
}

// ── Хуки ───────────────────────────────────────────────────────────────────

let _redraw = null;
function redrawSoon() {
  if (!_overlay.mode) return;
  clearTimeout(_redraw);
  _redraw = setTimeout(() => _overlay.drawHalos(), 150);
}

// Модуль импортируют листы, а их — тесты без Foundry: хуки только при живом ядре.
if (globalThis.Hooks) {
  Hooks.on("canvasReady", () => { _overlay.textures = null; refreshSightMask(); });
  Hooks.on("canvasTearDown", () => _overlay.clearHalos());
  // Метку снимают по-разному («-=ключ», удаление флага целиком) — проще
  // пересчитать маску на любое обновление актора, с задержкой на пачку.
  let _refresh = null;
  Hooks.on("updateActor", () => { clearTimeout(_refresh); _refresh = setTimeout(refreshSightMask, 150); });
  for (const h of ["createToken", "deleteToken", "updateToken", "createItem", "updateItem", "deleteItem"]) Hooks.on(h, redrawSoon);
  Hooks.on("sightRefresh", redrawSoon);
}
