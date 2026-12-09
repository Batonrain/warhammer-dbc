// module/rules/psy-duration.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Срок психосилы без поддержания (core-6 п.1). Записи Конструктора на силе
//  работали только пока сила поддерживается (apps/effects.mjs). Теперь успешная
//  манифестация силы со сроком включает её на этот срок:
//   • поле силы activeDuration (формула от PR) + activeUnit (round/minute/hour);
//   • если поле пустое — Тип «Длительное (X)» из текста силы (книга стр. 289:
//     «X Раундов без поддержания»).
//  Метка на предмете-силе — flags.warhammer-dbc.psyTimed, в той же форме, что
//  temp-grant (rules/temp-grant.mjs::isTempGrantExpired): Раунды в бою — до
//  того же Хода через N Раундов, вне боя — по Летоисчислению (6 с на Раунд).
//  Читатели: apps/effects.mjs::isItemActive, hooks.mjs (снятие по сроку),
//  sheets/tabs/psychic.mjs (включение). Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { isTempGrantExpired } from "./temp-grant.mjs";
import { SECONDS_PER_ROUND } from "./condition-duration.mjs";
import { mechFormulaTotalSafe } from "./mech-formula.mjs";

export const PSY_TIMED_FLAG = "psyTimed";
const UNIT_SECONDS = { round: SECONDS_PER_ROUND, minute: 60, hour: 3600, day: 86400 };

/**
 * Разбор книжного «Длительное (X)»: X — число/формула с единицей
 * («PR Раундов», «3 Хода», «½PR Ходов окр.▲», «Успехи Раундов», «PR часов»,
 * «½ Cor.b окр.▼ Раундов»). «Особое» и составные сроки («Дней/Недель») — null.
 */
function parseBookDuration(inner, epr, { deg = 0, cor = 0 } = {}) {
  let t = String(inner).trim();
  if (/особ/i.test(t) || t.includes("/")) return null;
  let unit = "round";
  if (/минут/i.test(t)) unit = "minute";
  else if (/час/i.test(t)) unit = "hour";
  else if (/дн|дня|день/i.test(t)) unit = "day";
  t = t.replace(/раунд[а-я]*|ход[а-я]*|минут[а-я]*|час[а-я]*|дн[а-я]*|день/gi, " ");
  const up = /окр\.?\s*▲/.test(t), down = /окр\.?\s*▼/.test(t);
  t = t.replace(/\(?окр\.?\s*[▲▼]\)?/g, " ").replace(/×/g, "*").replace(/Успех[а-я]*/gi, String(Number(deg) || 0))
    .replace(/Cor\.b/gi, String(Number(cor) || 0)).replace(/\bPR\b/gi, String(Number(epr) || 0)).trim();
  let half = false;
  if (t.startsWith("½")) { half = true; t = t.slice(1).trim(); }
  if (!t || !/^[\d+\-*\s]+$/.test(t)) return null;
  let v = Number(mechFormulaTotalSafe(t, {})) || 0;
  if (half) v = up ? Math.ceil(v / 2) : down ? Math.floor(v / 2) : Math.floor(v / 2);
  v = Math.max(0, Math.floor(v));
  return v > 0 ? { amount: v, unit } : null;
}

/** Число по формуле от PR («PR», «2*PR», «ceil(PR/2)», «3»); мусор — 0 (общий разбор Конструктора). */
function evalPr(formula, pr) {
  const f = String(formula ?? "").replace(/×/g, "*").trim();
  if (!f) return 0;
  return Math.max(0, Math.floor(Number(mechFormulaTotalSafe(f, { pr: Number(pr) || 0 })) || 0));
}

/** Срок силы при эPR каста: { amount, unit } или null — срока нет. */
export function psyDurationFor(system, epr, ctx = {}) {
  const s = system ?? {};
  if (s.activeDuration) {
    const amount = evalPr(s.activeDuration, epr);
    return amount > 0 ? { amount, unit: s.activeUnit || "round" } : null;
  }
  const text = [s.effect, s.description, ...(s.extraTypes ?? [])].map(x => String(x ?? "")).join(" ");
  // Внутри скобок бывает своя пара «(окр.▲)» — допускаем один уровень вложенности.
  const m = text.match(/Длительное\s*\(((?:[^()]|\([^)]*\))+)\)/i);
  if (!m) return null;
  return parseBookDuration(m[1], epr, ctx);
}

/** Метка срока от «сейчас». В бою Раунды — по бою, иначе — по Летоисчислению. */
export function psyTimedState({ amount, unit }, { worldTime = 0, combat = null } = {}) {
  if (unit === "round" && combat?.id) {
    return { unit: "round", combatId: combat.id, expiresAtRound: Number(combat.round) + amount, expiresAtTurn: Number(combat.turn) || 0 };
  }
  return { unit: "worldTime", expiresAt: Number(worldTime) + amount * (UNIT_SECONDS[unit] ?? SECONDS_PER_ROUND) };
}

/** Держит ли срок силу активной прямо сейчас. */
export function psyTimedActive(item, ctx = {}) {
  const st = item?.flags?.["warhammer-dbc"]?.[PSY_TIMED_FLAG];
  if (!st) return false;
  return !isTempGrantExpired(st, ctx);
}
