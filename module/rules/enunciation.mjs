// module/rules/enunciation.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЭНУНЦИЯ (корбук, «VI. Мистика», стр. 436; core-9 п.3) — чистые функции.
//
//  «Произнесение… свободным действием или реакцией (без траты Реакции), с
//  ограничением не более одного раза в Раунд. Энунциация не требует никакого
//  теста, но не позволяет персонажу говорить в тот же Раунд».
//  Допуск — один из шести наборов (ENUNCIATION_SETS). Цена — 1 непоглощаемого R
//  в голову и по 1 урона в I и F (ГМ может задать больше: число или формула);
//  демонам вдвое и тест Нестабильности; Демонхосты и Одержимые — как люди.
//  «Если урон в Характеристики опускает их ниже требований, персонаж не может
//  больше произносить Энунциации» — проверяется тем же допуском по текущим
//  значениям. «Сила Имён»: имя цели после фразы отменяет урон произносящему.
//
//  Энунциация — предмет снаряжения с флагом flags.warhammer-dbc.enunciation =
//  { power, successes, epr, mode, cost } (сила или ритуал, Успехи, эPR 1…20,
//  режим, цена урона). Эффект силы с этими Успехами и эPR Мастер применяет по
//  карточке (готового «манифестировать без теста» в системе нет).
// ════════════════════════════════════════════════════════════════════════════

import { SKILL_RANKS } from "../constants/characteristics.mjs";

export const ENUNCIATION_FLAG = "enunciation";
export const ENUNCIATION_ROUND_FLAG = "enunciationRound";
export const DEFAULT_COST = "1";

/**
 * Наборы допуска книги: Характеристика ≥ min и Навык ≥ rank (+10/+20),
 * плюс Талант, если указан.
 */
export const ENUNCIATION_SETS = Object.freeze([
  { char: "fel", min: 60, skill: "linguistics", rank: 10, label: "F 60, Linguistics +10" },
  { char: "fel", min: 50, skill: "linguistics", rank: 20, label: "F 50, Linguistics +20" },
  { char: "fel", min: 40, skill: "linguistics", rank: 20, talent: "Mimic", label: "F 40, Linguistics +20, Mimic" },
  { char: "int", min: 60, skill: "tradeLinguist", rank: 10, label: "I 60, Trade (Linguist) +10" },
  { char: "int", min: 50, skill: "tradeLinguist", rank: 20, label: "I 50, Trade (Linguist) +20" },
  { char: "int", min: 40, skill: "tradeLinguist", rank: 20, talent: "Total Recall", label: "I 40, Trade (Linguist) +20, Total Recall" }
]);

const rankBonus = r => SKILL_RANKS[r]?.bonus ?? -20;
const best = list => (list.length ? Math.max(...list) : -20);

/** Лучший ранг (числом) по нужному Навыку набора. */
export function enunciationSkillRank(actor, skill) {
  const g = actor?.system?.groupSkills ?? {};
  if (skill === "linguistics") return best((g.linguistics ?? []).map(e => rankBonus(e.rank)));
  return best((g.trade ?? []).filter(e => /linguist|лингвист/i.test(`${e.specKey || ""} ${e.specialty || ""} ${e.name || ""}`))
    .map(e => rankBonus(e.rank)));
}

/**
 * Какой набор допуска выполнен (первый подходящий) или null.
 * @param {object} actor
 * @param {(actor:object, name:string)=>boolean} hasTalent
 */
export function enunciationQualifies(actor, hasTalent = () => false) {
  const ch = actor?.system?.characteristics ?? {};
  return ENUNCIATION_SETS.find(s => (Number(ch[s.char]?.total) || 0) >= s.min
    && enunciationSkillRank(actor, s.skill) >= s.rank
    && (!s.talent || hasTalent(actor, s.talent))) ?? null;
}

/** Метка Раунда — та же форма, что combat/kenetai-state.mjs::roundTag. */
export function enunciationAllowedThisRound(usedTag, tag) {
  return !tag || usedTag !== tag;
}

/** Демон (вдвое и тест Нестабильности); Демонхост и Одержимый — как люди. */
export function isEnunciationDaemon(actor) {
  const sys = actor?.system ?? {};
  if (sys.possessed || sys.daemonhost) return false;
  return ["daemon", "demonPrince"].includes(actor?.type) || !!sys.isDaemon;
}

/** Данные Энунциации предмета с умолчаниями. */
export function enunciationData(item) {
  const d = item?.flags?.["warhammer-dbc"]?.[ENUNCIATION_FLAG] ?? {};
  return {
    power: String(d.power || ""),
    successes: Math.max(1, Number(d.successes) || 1),
    epr: Math.min(20, Math.max(1, Number(d.epr) || 1)),
    mode: String(d.mode || ""),
    cost: String(d.cost || DEFAULT_COST)
  };
}
