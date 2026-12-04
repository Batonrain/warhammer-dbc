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
export function diseaseTicks(test, infectedAt, { from, to } = {}, cap = MAX_DISEASE_TICKS) {
  const out = [];
  const f = Number(from), t = Number(to), start = Number(infectedAt) || 0;
  if (!(t > f)) return out;
  if (test?.morning) {
    let day = Math.floor((Math.max(f, start) - MORNING_OFFSET) / SECONDS_PER_DAY) + 1;
    for (let at = day * SECONDS_PER_DAY + MORNING_OFFSET; at <= t && out.length < cap; at += SECONDS_PER_DAY) {
      if (at > f && at > start) out.push(at);
    }
    return out;
  }
  const every = (Number(test?.everyHours) || 0) * SECONDS_PER_HOUR;
  if (!(every > 0)) return out;
  let k = Math.max(1, Math.floor((f - start) / every) + 1);
  for (let at = start + k * every; at <= t && out.length < cap; at = start + (++k) * every) {
    if (at > f) out.push(at);
  }
  return out;
}

/**
 * Все тики всех тестов по часам за (from, to] — по порядку времени (ревью:
 * стадии Трескающихся Костей должны меняться между тиками, а не после всех).
 * При равном моменте — в порядке тестов в списке.
 * @returns {{at:number, test:object, idx:number}[]}
 */
export function diseaseTickSchedule(tests, infectedAt, range) {
  // Предел — на общее расписание (MAX на тест × число тестов), а не на каждый
  // тест отдельно: иначе частый тест (раз в 7 ч) обрезался бы до первых ~9
  // суток и терял тики поздних стадий при длинном пропуске (ревью 2).
  const list = tests ?? [];
  return list.flatMap((test, idx) => diseaseTicks(test, infectedAt, range, MAX_SCHEDULE_SCAN).map(at => ({ at, test, idx })))
    .sort((a, b) => a.at - b.at || a.idx - b.idx)
    .slice(0, MAX_DISEASE_TICKS * Math.max(1, list.length));
}
/** Потолок перебора одного теста при сборке общего расписания (защита от бесконечного цикла). */
const MAX_SCHEDULE_SCAN = 2000;

/**
 * Урон в Характеристику с полом («T не может упасть ниже 1»): сколько подать в
 * applyCharDamage, чтобы с её надбавками (Генетическое Угасание, Нестабильный
 * Геном — surcharge) Характеристика не ушла ниже floor.
 */
export function flooredCharDamage(amount, cur, floor, surcharge = 0) {
  const a = Math.max(0, Number(amount) || 0);
  if (!(Number(floor) > 0)) return a;
  return Math.max(0, Math.min(a, (Number(cur) || 0) - Number(floor) - (Number(surcharge) || 0)));
}

/** Подпись стадии по числу провалов (failStage.stageTexts). */
export function failStageText(stage, count) {
  const c = Number(count) || 0;
  return (stage?.stageTexts ?? []).find(s => c >= (Number(s.from) || 0) && c <= (Number(s.to) || Infinity))?.text ?? "";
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
  // "prayer" (Штамм Фидаэ) — одиночный тест верующего: тот же банк в 1 Успех.
  if (sys?.cureMode === "bank" || sys?.cureMode === "prayer") {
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

/**
 * Лечение отдыхом (cureMode "rest", Вздох Смерти): «неделя непрерывного отдыха,
 * затем тест». Отдых — режим лечения «Отдых» или «Постельный режим» на момент
 * тика Календаря; активный режим обнуляет отсчёт.
 * @returns {{patch: object|null, due: boolean}} due — пора бросать тест (отсчёт
 *   в patch уже перезапущен: провал — новая неделя, успех снимает болезнь).
 */
export function restCureStep(sys, regimen, { from, to }) {
  if (sys?.cureMode !== "rest" || !(Number(sys.cureRestDays) > 0)) return { patch: null, due: false };
  const since = Number(sys.restSince) || 0;
  if (regimen !== "rest" && regimen !== "bedRest") return { patch: since ? { "system.restSince": 0 } : null, due: false };
  const start = since || Number(from) || 0;
  if (Number(to) - start >= Number(sys.cureRestDays) * SECONDS_PER_DAY) return { patch: { "system.restSince": Number(to) || 0 }, due: true };
  return { patch: since ? null : { "system.restSince": start }, due: false };
}

/**
 * Порог молитвы об излечении (Штамм Фидаэ): «касание истинно верующего и минута
 * молитвы тестом Forbidden Lore (Heresy)(W)+0 или Scholastic Lore (Imperial
 * Cult)(W)+0 (в зависимости от веры)» — берётся лучший из двух, на W.
 * Навык группы считается от своей Характеристики (groupSkills[...].total, обычно I);
 * от W — та же надбавка ранга поверх W. Нет специализации — W−20 (неизученный навык).
 * @returns {{value:number, label:string}}
 */
export function prayerCureThreshold(actor) {
  const ch = actor?.system?.characteristics ?? {};
  const wp = Number(ch.wp?.total) || 0;
  // Forbidden Lore без изучения не бросается вовсе (constants/skills.mjs, cannotUntrained).
  const pick = (group, re, label, untrained = true) => {
    const list = actor?.system?.groupSkills?.[group];
    const hit = Array.isArray(list) ? list.find(e => re.test(String(e?.specialty || e?.name || ""))) : null;
    if (hit && hit.total != null) return { value: wp + (Number(hit.total) - (Number(ch[hit.char || "int"]?.total) || 0)), label };
    return untrained ? { value: wp - 20, label: `${label}, не изучен` } : { value: -Infinity, label };
  };
  const a = pick("forbiddenLore", /heres|ерес/i, "Forbidden Lore (Heresy)(W)", false);
  const b = pick("scholasticLore", /imperial\s*cult|имперск\S*\s*культ/i, "Scholastic Lore (Imperial Cult)(W)");
  return a.value >= b.value ? a : b;
}

/** Срок прошёл — болезнь «прошла сама» (cureMode "days"). */
export function cureByTimeDue(sys, now) {
  return sys?.cureMode === "days" && Number(sys.cureEndsAt) > 0 && Number(now) >= Number(sys.cureEndsAt);
}

/** Ключ замка урона «не лечится, пока болезнь не излечена». */
export const diseaseLockKey = item => `disease:${item?.id ?? ""}`;
