// module/rules/enunciation.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЭНУНЦИЯ (корбук, «VI. Мистика», стр. 436; core-9 п.3) — чистые функции.
//
//  Решение Сергея 28.11.2026: Энунциация — отдельный раздел на вкладке МИСТИКА;
//  создаётся из уже имеющейся психосилы «с заранее определёнными PR и
//  связанностью… по сути шаблон психосилы, в котором ничего не меняется после
//  создания». Поэтому Энунциация — это КОПИЯ предмета психосилы на акторе с
//  флагом flags.warhammer-dbc.enunciation = { epr, successes, variantIdx,
//  profileIdx, cost, sourceName } — числа задаются один раз при создании и
//  больше не правятся. Копия опыта не стоит (cost 0) и tPR на поддержание не
//  тратит (sustainCost 0): «Энунциированные психосилы, требующие поддержания,
//  не влияют на tPR и феномены пользователя».
//
//  Книга: «Произнесение… свободным действием или реакцией (без траты Реакции),
//  с ограничением не более одного раза в Раунд. Энунциация не требует никакого
//  теста, но не позволяет персонажу говорить в тот же Раунд». Эффект — как
//  манифестация этой психосилы с жёстко заданными Успехами и эPR (1…20) и
//  режимом. Допуск — один из шести наборов (ENUNCIATION_SETS). Цена — 1
//  непоглощаемого R в голову и по 1 урона в I и F (ГМ может задать больше:
//  число или формула); демонам вдвое и тест Нестабильности; Демонхосты и
//  Одержимые — как люди. «Если урон в Характеристики опускает их ниже
//  требований, персонаж не может больше произносить Энунциации» — тот же
//  допуск по текущим значениям. «Сила Имён»: имя цели отменяет урон.
// ════════════════════════════════════════════════════════════════════════════

import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { itemHasName } from "./predicates.mjs";

export const ENUNCIATION_FLAG = "enunciation";
export const ENUNCIATION_ROUND_FLAG = "enunciationRound";
export const DEFAULT_COST = "1";
export const EPR_MIN = 1;
export const EPR_MAX = 20;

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

/** Предмет — Энунциация (шаблон психосилы). */
export const isEnunciation = item => item?.type === "psychicPower" && !!item?.flags?.["warhammer-dbc"]?.[ENUNCIATION_FLAG];

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

/** Параметры Энунциации, приведённые к допустимым. */
export function normalizeEnunciationParams(p = {}) {
  return {
    epr: clampInt(p.epr, EPR_MIN, EPR_MAX, EPR_MIN),
    successes: clampInt(p.successes, 1, 99, 1),
    variantIdx: clampInt(p.variantIdx, -1, 99, -1),
    profileIdx: clampInt(p.profileIdx, -1, 99, -1),
    cost: String(p.cost ?? "").trim() || DEFAULT_COST,
    sourceName: String(p.sourceName ?? "")
  };
}

/** Данные Энунциации предмета (с умолчаниями). */
export function enunciationData(item) {
  return normalizeEnunciationParams(item?.flags?.["warhammer-dbc"]?.[ENUNCIATION_FLAG] ?? {});
}

/**
 * Данные нового предмета-Энунциации из психосилы (item.toObject()).
 * Копия: опыта не стоит, tPR не тратит, поддержание снято; числа — в флаге.
 */
export function enunciationFromPower(powerData, params = {}) {
  const p = normalizeEnunciationParams({ ...params, sourceName: params.sourceName || powerData?.name });
  const data = structuredClone(powerData ?? {});
  delete data._id;
  delete data._stats;
  data.name = `Энунциация: ${p.sourceName}`;
  data.system = { ...(data.system ?? {}), cost: 0, sustainCost: 0, isSustained: false, sustainedDegree: null, sustainedEpr: null };
  data.flags = { ...(data.flags ?? {}), "warhammer-dbc": { ...(data.flags?.["warhammer-dbc"] ?? {}), [ENUNCIATION_FLAG]: p } };
  return data;
}

/** Опции executePsychotest для произнесения: без теста, без Феноменов, без траты действия. */
export function enunciationManifestOpts(item) {
  const d = enunciationData(item);
  return {
    mPR: d.epr, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false, pushChoice: 1,
    damagePR: 0, rangePR: 0, profileIdx: d.profileIdx, variantIdx: d.variantIdx,
    freeAction: true, enunciation: { deg: d.successes, epr: d.epr }
  };
}

/** Есть ли у актора Талант набора допуска (Mimic, Total Recall). */
export const hasEnunciationTalent = (actor, name) => [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, name));

/** Строка раздела «Энунция» для шаблона (вкладка МИСТИКА, sheets/sheet-helpers.mjs). */
export function enunciationRow(actor, item, gate = enunciationQualifies(actor, hasEnunciationTalent)) {
  const d = enunciationData(item);
  return {
    id: item.id, name: item.name, sourceName: d.sourceName, epr: d.epr, successes: d.successes,
    variantIdx: d.variantIdx, profileIdx: d.profileIdx, cost: d.cost,
    sustainable: !!item.system?.sustainable, isSustained: !!item.system?.isSustained,
    canSpeak: !!gate, gateLabel: gate?.label ?? "", gateHint: gate ? "" : ENUNCIATION_SETS.map(s => s.label).join("; ")
  };
}
