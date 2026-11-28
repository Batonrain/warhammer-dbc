// module/rules/disease-course.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Течение болезни (core-11 п.2, Основная книга, «Болезни» стр. 470–472):
//  когда приходят тесты, сколько урона за провал, как копится лечение.
//  Чистая арифметика по полям предмета disease (module/data/item/disease.mjs);
//  броски и карточки — combat/disease-course.mjs, часы — combat/
//  condition-clock.mjs (обработчик "diseaseCourse").
//
//  Книга задаёт три вида лечения, и все три здесь:
//  - «набора 14 Успехов на расширенном тесте Medicae–40, в котором каждый
//    тест проводится раз в сутки» — банк (cureMode "bank", cureBank 14);
//    «тест Medicae +0» без банка — тот же банк размером 1;
//  - «проходит само по себе за 2-3 недели или 1 неделю постельного режима.
//    Каждый Успех на тесте Medicae+0… позволяет сократить время лечения на 1
//    день» — срок (cureMode "days").
//
//  «Успехи» — степени успеха теста (rules/roll-outcome.mjs::testOutcome.deg),
//  как у банка Ремесла (apps/craft-workshop.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";

const SECONDS_PER_HOUR = 3600;
/** «Утром каждого дня» — 6:00 по Календарю. */
export const MORNING_OFFSET = 6 * SECONDS_PER_HOUR;
/** Предел тиков одного теста за один сдвиг Календаря (свод — одна карточка). */
export const MAX_DISEASE_TICKS = 30;

/** Все Характеристики, кроме Бесчестия («во все Характеристики»). */
const ALL_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

/**
 * Моменты тестов теста-по-часам, наступившие в (from, to].
 * @param {{everyHours?:number, morning?:boolean}} test
 * @param {number} infectedAt момент заражения (отсчёт everyHours)
 * @returns {number[]} worldTime каждого тика
 */
export function diseaseTicks(test, infectedAt, { from, to } = {}) {
  const out = [];
  const f = Number(from), t = Number(to), start = Number(infectedAt) || 0;
  if (!(t > f)) return out;
  if (test?.morning) {
    let day = Math.floor((Math.max(f, start) - MORNING_OFFSET) / SECONDS_PER_DAY) + 1;
    for (let at = day * SECONDS_PER_DAY + MORNING_OFFSET; at <= t && out.length < MAX_DISEASE_TICKS; at += SECONDS_PER_DAY) {
      if (at > f && at > start) out.push(at);
    }
    return out;
  }
  const every = (Number(test?.everyHours) || 0) * SECONDS_PER_HOUR;
  if (!(every > 0)) return out;
  let k = Math.max(1, Math.floor((f - start) / every) + 1);
  for (let at = start + k * every; at <= t && out.length < MAX_DISEASE_TICKS; at = start + (++k) * every) {
    if (at > f) out.push(at);
  }
  return out;
}

/** Куда ложится урон: список Характеристик, "wounds" — Раны. */
export function diseaseDamageKeys(test) {
  const raw = String(test?.keys ?? "t").trim().toLowerCase();
  if (raw === "all") return ALL_KEYS;
  if (raw === "wounds") return ["wounds"];
  return raw.split(/[,\s]+/).filter(k => ALL_KEYS.includes(k));
}

/** Формула урона с подставленными Провалами: "1d5+{dof}" → "1d5+3". */
export function diseaseDamageFormula(test, dof = 0) {
  return String(test?.formula || "{dof}").replaceAll("{dof}", String(Math.max(1, Math.floor(Number(dof) || 1))));
}

/** Сколько секунд до следующего теста лечения (0 — можно сейчас). */
export function cureWaitSeconds(sys, now) {
  const every = (Number(sys?.cureEveryHours) || 0) * SECONDS_PER_HOUR;
  const last = Number(sys?.cureLastAt) || 0;
  if (!every || !last) return 0;
  return Math.max(0, last + every - Number(now));
}

/**
 * Итог одного теста лечения.
 * @param {object} sys system болезни
 * @param {{success:boolean, deg:number}} test
 * @param {number} now worldTime
 * @returns {{patch: object, cured: boolean, progress: number, need: number, daysCut: number}}
 */
export function cureStep(sys, { success, deg }, now) {
  const patch = { "system.cureLastAt": Number(now) || 0 };
  const dos = success ? Math.max(1, Math.floor(Number(deg) || 1)) : 0;
  if (sys?.cureMode === "bank") {
    const need = Math.max(1, Number(sys.cureBank) || 1);
    const progress = (Number(sys.cureProgress) || 0) + dos;
    patch["system.cureProgress"] = progress;
    return { patch, cured: progress >= need, progress, need, daysCut: 0 };
  }
  if (sys?.cureMode === "days" && dos) {
    const ends = Number(sys.cureEndsAt) || 0;
    if (ends) {
      const next = ends - dos * SECONDS_PER_DAY;
      patch["system.cureEndsAt"] = next;
      return { patch, cured: next <= now, progress: 0, need: 0, daysCut: dos };
    }
  }
  return { patch, cured: false, progress: 0, need: 0, daysCut: 0 };
}

/** Срок прошёл — болезнь «прошла сама» (cureMode "days"). */
export function cureByTimeDue(sys, now) {
  return sys?.cureMode === "days" && Number(sys.cureEndsAt) > 0 && Number(now) >= Number(sys.cureEndsAt);
}

/** Ключ замка урона «не лечится, пока болезнь не излечена». */
export const diseaseLockKey = item => `disease:${item?.id ?? ""}`;
