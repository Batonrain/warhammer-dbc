// module/combat/perception-scene.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Foundry-обвязка восприятия (правила — rules/perception.mjs): собирает с
//  живого канваса то, чего чистый модуль знать не может, — стены зрения и
//  звука, источники света и тьмы (полигоны с учётом стен), глобальное
//  освещение, зоны Трудного Ландшафта с галочками «Дым или туман» и «Тьма».
//
//  Всё читается осторожно: нет канваса/поля — функция ctx не задаётся, и
//  rules/perception.mjs отвечает «как без этого знания» (только дальность и
//  сектор). Сцена с выключенным зрением токенов освещения не ведёт: штрафы
//  света тогда не отмечаются сами — их по-прежнему ставит стол галочкой.
// ════════════════════════════════════════════════════════════════════════════

import { lightLevelAt, segmentCrossesZones, perceives, hears } from "../rules/perception.mjs";
import { psyVeils } from "./psy-fields.mjs";
import { DIFFICULT_TERRAIN_TYPE } from "../regions/difficult-terrain.mjs";
import { setBattleSignsSight } from "../rules/command.mjs";

const canvasReady = () => typeof canvas !== "undefined" && !!canvas?.ready && !!canvas.scene;

function collide(type) {
  const backend = (typeof CONFIG !== "undefined") ? CONFIG.Canvas?.polygonBackends?.[type] : null;
  if (!backend?.testCollision) return undefined;
  return (from, to) => {
    try { return !!backend.testCollision(from, to, { type, mode: "any" }); } catch { return false; }
  };
}

const sourcesOf = coll => [...(coll?.values?.() ?? coll ?? [])];

function sourceShape(s) {
  const d = s.data ?? {};
  const shape = s.shape;
  return {
    x: Number(d.x) || 0, y: Number(d.y) || 0,
    bright: Number(d.bright) || 0, dim: Number(d.dim) || 0,
    radius: Math.max(Number(d.radius) || 0, Number(d.dim) || 0, Number(d.bright) || 0) || undefined,
    contains: shape?.contains ? p => shape.contains(p.x, p.y) : undefined
  };
}

/** Зоны Трудного Ландшафта с включённой галочкой `prop` («smoke» / «dark»). */
export function terrainZones(prop) {
  if (!canvasReady()) return [];
  const out = [];
  for (const region of canvas.scene.regions ?? []) {
    const on = [...(region.behaviors ?? [])].some(b => b.type === DIFFICULT_TERRAIN_TYPE && !b.disabled && b.system?.[prop]);
    if (!on || typeof region.testPoint !== "function") continue;
    out.push({ contains: p => { try { return !!region.testPoint({ x: p.x, y: p.y, elevation: p.elevation ?? 0 }); } catch { return false; } } });
  }
  return out;
}

/** Освещение сцены для rules/perception.mjs::lightLevelAt. */
export function sceneLightEnv() {
  if (!canvasReady()) return { tracked: false };
  const scene = canvas.scene;
  if (scene.tokenVision === false) return { tracked: false };
  const global = canvas.environment?.globalLightSource;
  const lights = sourcesOf(canvas.effects?.lightSources)
    .filter(s => s && s !== global && s.active !== false && !s.isPreview)
    .map(sourceShape);
  const darkness = sourcesOf(canvas.effects?.darknessSources)
    .filter(s => s && s.active !== false)
    .map(sourceShape);
  return {
    tracked: true,
    globalLight: !!global?.active,
    globalBright: scene.environment?.globalLight?.bright !== false,
    lights, darkness,
    darkZones: terrainZones("dark")
  };
}

/** Функции живой сцены для rules/perception.mjs (perceives/hears). */
export function liveCtx() {
  if (!canvasReady()) return {};
  const env = sceneLightEnv();
  const smoke = terrainZones("smoke");
  return {
    sightBlocked: collide("sight"),
    soundBlocked: collide("sound"),
    lightAt: env.tracked ? p => lightLevelAt(p, env) : undefined,
    smokeBetween: smoke.length ? (a, b) => segmentCrossesZones(a, b, smoke) : undefined
  };
}

const docOf = t => t?.document ?? t;
const gridOf = () => canvas.scene?.grid ?? canvas.grid;

/** Чего наблюдатель не видит сквозь Тьму и Метель психосил (combat/psy-fields.mjs). */
function withVeils(ctx, observer) {
  const veils = psyVeils(observer);
  if (!veils.length) return ctx;
  const hides = (a, b) => veils.some(v => Math.hypot(b.x - a.x, b.y - a.y) > v.min && segmentCrossesZones(a, b, [v]));
  return { ...ctx, smokeBetween: (a, b) => !!ctx.smokeBetween?.(a, b) || hides(a, b) };
}

/** Живые токены сцены враждебного `me` расположения (без нейтральных и без убитых). Без своего токена — враги «дружественной» стороны. */
export function livingFoeTokens(me, actor = null) {
  const m = docOf(me);
  const myDisp = m?.disposition ?? 1;
  return (globalThis.canvas?.tokens?.placeables ?? []).filter(t => t.actor && t.actor !== actor && t.document?.id !== m?.id
    && t.document?.disposition !== undefined && t.document.disposition !== 0 && t.document.disposition !== myDisp
    && !t.actor.getFlag?.("warhammer-dbc", "deceased"));
}

/** Документы из `candidates`, которые воспринимают `target` (зрением или чувствами). */
export function tokensThatPerceive(target, candidates) {
  if (!canvasReady()) return [];
  const ctx = liveCtx();
  const t = docOf(target);
  return (candidates ?? []).map(docOf).filter(c => c && c.id !== t?.id && perceives(c, t, gridOf(), withVeils(ctx, c)).seen);
}

/** Документы из `candidates`, которые `source` воспринимает (зрением или чувствами) — обратное tokensThatPerceive. */
export function tokensPerceivedBy(source, candidates) {
  if (!canvasReady()) return [];
  const s = docOf(source);
  const ctx = withVeils(liveCtx(), s);
  return (candidates ?? []).map(docOf).filter(c => c && c.id !== s?.id && perceives(s, c, gridOf(), ctx).seen);
}

/** Документы из `candidates`, которые слышат `source` в `range` м (не оглохли, звук не глушит стена). */
export function tokensThatHear(source, candidates, range) {
  if (!canvasReady()) return [];
  const ctx = { ...liveCtx(), range };
  const s = docOf(source);
  return (candidates ?? []).map(docOf).filter(c => c && c.id !== s?.id && hears(c, s, gridOf(), ctx));
}

/**
 * Что сцена говорит о видимости для окна атаки: освещённость у цели и дым
 * на линии огня. null-поля — сцена этого не знает (галочки остаются ручными).
 * @returns {{light: string|null, smoke: boolean}}
 */
export function attackVisibility(attackerToken, targetToken) {
  if (!canvasReady() || !attackerToken || !targetToken) return { light: null, smoke: false };
  const a = attackerToken.center ?? null;
  const b = targetToken.center ?? null;
  if (!a || !b) return { light: null, smoke: false };
  const env = sceneLightEnv();
  const smoke = terrainZones("smoke");
  const ctx = withVeils({ smokeBetween: (p, q) => segmentCrossesZones(p, q, smoke) }, docOf(attackerToken));
  return { light: lightLevelAt(b, env), smoke: ctx.smokeBetween(a, b) };
}

// Боевые Жесты (rules/command.mjs::battleSignsReach): подчинённый должен видеть командира.
// Нет сцены или токена у кого-то из двоих — true, решает стол.
export function seesCommander(actor, head) {
  const mine = actor?.getActiveTokens?.()?.[0];
  const theirs = head?.getActiveTokens?.()?.[0];
  if (!mine || !theirs || !canvasReady()) return true;
  return tokensPerceivedBy(mine, [theirs]).length > 0;
}
setBattleSignsSight(seesCommander);
