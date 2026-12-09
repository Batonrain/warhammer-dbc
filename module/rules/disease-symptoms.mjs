// module/rules/disease-symptoms.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Симптомы болезней Основной книги, которые действуют на тесты (стр. 471–472,
//  29.11.2026, «доделать все 7»). Чистый модуль: правила для источника
//  diseaseSymptoms (rules/sources.mjs) и расчёт стадий Вируса Облитератора.
//
//  Мемовирус (поля recallAuto, curiosityMod, socialPerWeek/socialMax):
//   • «автоматически проходит броски на то, чтобы вспомнить что-то» —
//     галочка автоуспеха в окне теста («вспоминаю»);
//   • «столкнувшись с возможностью изучить неизвестное, тест W−20» — галочка
//     −20 на тест W;
//   • «в течение 4 недель… −5 за каждую неделю на все социальные
//     взаимодействия, в которых он не может немедленно узнать что-то новое,
//     до −20, который остаётся навсегда» — отмеченная заранее галочка на
//     социальных Навыках (снять, если узнать новое можно).
//
//  Вирус Облитератора (obliteratorVirus): стадия — полные недели с заражения
//  (инкубация — неделя 0), 1–6:
//   1) +10 BS, +20 удержать оружие в руках (сопротивление Обезоруживанию);
//   2) стрелковое оружие в руке дольше 2 Ходов прирастает (combat/disease-course.mjs);
//   3) срастается с оружием и бронёй — не оторвать;
//   4) Tech-Use+0, иначе 1d10 перманентного урона I;
//   5) Tech-Use+10, иначе 2d10 перманентного урона I; Machine (8), Unnatural S (4),
//      Unnatural T (4), Size (1), броня поглощается;
//   6) полноценный Облитератор (стр. 128), I ниже 50 — безумие.
// ════════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";

const WEEK = 7 * SECONDS_PER_DAY;

/** Полных недель с заражения (0 — нет метки заражения). */
export function weeksSinceInfection(sys, now) {
  const at = Number(sys?.infectedAt) || 0;
  if (!at || Number(now) < at) return 0;
  return Math.floor((Number(now) - at) / WEEK);
}

/** Стадия Вируса Облитератора 0…6. */
export function obliteratorStage(sys, now) {
  return sys?.obliteratorVirus ? Math.min(6, weeksSinceInfection(sys, now)) : 0;
}

/** Штраф Мемовируса к социальным Навыкам (≤ 0). */
export function memovirusSocialPenalty(sys, now) {
  const per = Number(sys?.socialPerWeek) || 0;
  if (!per) return 0;
  const cap = Number(sys?.socialMax) || Infinity;
  return -Math.min(cap, per * weeksSinceInfection(sys, now));
}

/** Хватает ли ранга Tech-Use: «Tech-Use+0» — Знает, «+10» — Тренированное. */
const RANK_ORDER = ["untrained", "knows", "trained", "veteran", "expert"];
export function techUseAtLeast(actor, rank) {
  const have = RANK_ORDER.indexOf(String(actor?.system?.skills?.techUse?.rank ?? "untrained"));
  return have >= RANK_ORDER.indexOf(rank);
}

/**
 * Правила симптомов одной действующей болезни.
 * @param {object} item болезнь (system.active, прошедшая isItemActive)
 * @param {number} now worldTime
 * @param {{anyFused?: boolean}} [o] у носителя есть приросшее оружие (стадия 2+)
 */
export function diseaseSymptomRules(item, now, { anyFused = false } = {}) {
  const s = item?.system ?? {};
  const id = item?.id ?? item?.name ?? "disease";
  const name = item?.name ?? "Болезнь";
  const out = [];
  if (s.recallAuto) out.push({ id: `disease.recall.${id}`, label: `${name}: идеальная память`, when: {},
    effects: [{ kind: "autoSuccess", target: "all", label: `🧠 Вспоминаю (${name}): автоуспех` }] });
  if (Number(s.curiosityMod)) out.push({ id: `disease.curiosity.${id}`, label: `${name}: тяга к новому`, when: {},
    effects: [{ kind: "rollBonus", target: "basedon:wp", value: Number(s.curiosityMod), askOnly: true, label: `🧠 Устоять перед новым знанием (${name})` }] });
  const social = memovirusSocialPenalty(s, now);
  if (social < 0) out.push({ id: `disease.social.${id}`, label: `${name}: потеря интереса к людям`, when: {},
    effects: [{ kind: "rollBonus", target: "social", value: social, preChecked: true, label: `🧠 ${name}: узнать новое тут нельзя` }] });
  const stage = obliteratorStage(s, now);
  if (stage >= 1) out.push({ id: `disease.obliterator.${id}`, label: `${name}: стадия ${stage}`, when: {},
    effects: [
      { kind: "rollBonus", target: "basedon:bs", value: 10, auto: true, label: `⚙ ${name}: BS +10` },
      { kind: "rollBonus", target: "disarmresist", value: 20, auto: true, label: `⚙ ${name}: удержать оружие +20` },
      ...(stage >= 2 && anyFused ? [{ kind: "grantFlag", target: "combat.cannotBeDisarmed" }] : [])
    ] });
  return out;
}
