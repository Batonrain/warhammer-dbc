// module/rules/hell-bottle.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ритуал «Ад в Бутылке» (core стр. 398) — чистые правила.
//
//  Книга: сразу после призыва демона в Истинной Форме — встречный тест
//  Forbidden Lore (Daemons) +0 vs W+0 демона. Победа: дух заключён в крови на
//  Успехи лет; срок вышел или сосуд разбит — демон является в Истинной Форме,
//  враждебен ко всему живому и 5×Успехи Ходов иммунен к Владычеству. Цена: все
//  попытки призвать того же демона с участием любого из Ритуалистов — −30.
//  Запись сосуда лежит в общей копилке отложенных призывов (kind "bottle").
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { SECONDS_PER_ROUND } from "./condition-duration.mjs";

const NS = "warhammer-dbc";
export const HELL_BOTTLE = "Hell in a Bottle";
export const BOTTLE_GRUDGE_FLAG = "bottleGrudges";
export const DOMINION_IMMUNE_FLAG = "dominionImmune";
export const BOTTLE_GRUDGE = -30;
export const BOTTLE_YEAR = 365 * 86400;
const TURNS_PER_SUCCESS = 5;

const key = name => String(name ?? "").split("/").map(s => s.trim().toLowerCase()).filter(Boolean);

/** Это ритуал «Ад в Бутылке». */
export const isHellInBottle = item => !!item && itemHasName(item, HELL_BOTTLE);

/** Демоны, которых этот актор заключал в сосуд. */
export function bottleGrudgesOf(actor) {
  const v = actor?.flags?.[NS]?.[BOTTLE_GRUDGE_FLAG];
  return Array.isArray(v) ? v : [];
}

/** −30, если кто-то из участников заключал в сосуд этого же демона. */
export function bottleGrudgePenalty(demonName, participants = []) {
  const want = key(demonName);
  if (!want.length) return 0;
  return participants.some(a => bottleGrudgesOf(a).some(n => key(n).some(k => want.includes(k)))) ? BOTTLE_GRUDGE : 0;
}

/** Срок иммунитета к Владычеству: 5×Успехи Ходов — Раундами боя или секундами вне боя. */
export function dominionImmunity(successes, { now = 0, combat = null } = {}) {
  const turns = TURNS_PER_SUCCESS * Math.max(1, Number(successes) || 1);
  const round = Number(combat?.round);
  return combat?.id && Number.isFinite(round) ? { combatId: combat.id, round: round + turns, until: 0 }
    : { combatId: "", round: 0, until: (Number(now) || 0) + turns * SECONDS_PER_ROUND };
}

/** Действует ли иммунитет сейчас. */
export function isDominionImmune(demon, { now = 0, combat = null } = {}) {
  const f = demon?.getFlag?.(NS, DOMINION_IMMUNE_FLAG) ?? demon?.flags?.[NS]?.[DOMINION_IMMUNE_FLAG];
  if (!f) return false;
  if (f.combatId) return combat?.id === f.combatId && (Number(combat.round) || 0) < Number(f.round);
  return (Number(now) || 0) < Number(f.until);
}
