// module/rules/legion-culture.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Культура Легиона/Ордена персонажа как источник правил (core-11 п.4,
//  Основная книга, «Черты Легионов» стр. 489–506).
//
//  Культура может быть ЧУЖОГО легиона: «геносемя ты сохраняешь, а культуру
//  перенимаешь» (constants/legions.mjs::buildCultureLegionOptions) —
//  system.geneSeed.cultureLegion/cultureChapter, пусто — как у геносемени.
//  У ордена культура своя, если в данных ордена записан её текст; иначе —
//  культура легиона-основателя (тот же приём, что resolveCulture).
//
//  Сверх машинных списков (cult — дружественные/враждебные/выданные Навыки и
//  Таланты) Культура несёт `cultureFx` — то, что считает система:
//  - eliteDiscount { name, amount, bypassReq } — «–500 XP к стоимости этого
//    Элитного Архетипа», «даже при недостаточных требованиях»;
//  - grantTraits [имя] — Черта из библиотеки (Гвозди Мясника у XII);
//  - charGrant { t: "average" } — бесплатное улучшение Характеристики
//    («продвижение Т до +10» у XIV), как кнопка ★ на листе (grantedImp);
//  - reroll { label, skills[], vsAstartes } — переброс раз за сцену или бой
//    (combat/legion-reroll.mjs).
//
//  Чистый модуль: читает только данные актора и constants/legions.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { getLegion } from "../constants/legions.mjs";
import { itemHasName } from "./predicates.mjs";

/**
 * Чья Культура у персонажа: { legion, chapter|null, key }.
 * key — "XII" (культура легиона) или "I/vengeance" (своя культура ордена).
 * null — не Астартес / легион не выбран.
 */
export function cultureSourceOf(actor) {
  const gs = actor?.system?.geneSeed;
  if (!gs) return null;
  const legionId = gs.cultureLegion || gs.legion;
  const legion = getLegion(legionId);
  if (!legion) return null;
  const chapterId = gs.cultureLegion ? (gs.cultureChapter || "") : (gs.chapter || "");
  const chapter = chapterId ? (legion.chapters.find(c => c.id === chapterId) || null) : null;
  const own = chapter && chapter.culture ? chapter : null;
  return { legion, chapter: own, key: own ? `${legion.id}/${own.id}` : legion.id };
}

/** Ключ Культуры — для условия правил `culture` (rules/predicates.mjs). */
export function cultureKeyOf(actor) {
  return cultureSourceOf(actor)?.key ?? "";
}

/** Особенности Культуры, которые считает система (см. шапку). {} — нет. */
export function cultureFxOf(actor) {
  const src = cultureSourceOf(actor);
  if (!src) return {};
  return (src.chapter ? src.chapter.cultureFx : src.legion.cultureFx) || {};
}

/**
 * Скидка Культуры на Элитный архетип.
 * @returns {{amount:number, bypassReq:boolean, label:string}|null}
 */
export function cultureEliteDiscount(actor, doc) {
  const d = cultureFxOf(actor).eliteDiscount;
  if (!d || !doc || !itemHasName(doc, d.name)) return null;
  const src = cultureSourceOf(actor);
  const who = src.chapter ? src.chapter.name : src.legion.name;
  return { amount: Number(d.amount) || 0, bypassReq: !!d.bypassReq, label: `Культура (${who})` };
}

// ── Короткие Команды и Культура (Основная книга, «Легионы»; мелкий остаток 29.11) ─
// Книга: «Уменьшает расчётные Успехи ПОЛУЧЕННЫХ Коротких Команд на 2 до минимума
// в 1, если у КОМАНДИРА нет Таланта Iron Discipline» (IV Железные Воины,
// Железный Ковен, Стальное Братство, Кроверожденные — у последних своя Культура
// не заведена, ключ легиона); «Увеличивает расчётные Успехи полученных Коротких
// Команд на 2, если командир имеет Навык Forbidden Lore (Codex Astartes)+20»
// (VII Молоты Дорна); «…на 2 при Слаженности +30 и выше» (XVI Чёрный Легион).
// Культура — у ПОЛУЧАТЕЛЯ, Талант/Навык — у командира (ревью 29.11): поправка
// считается в узле командования получателя (combat/command-state.mjs::commandNodesFor).
const SHORT_MINUS_NO_IRON = ["IV", "IV/ironcoven", "IV/steelbrethren"];
const RANK_AT_LEAST_20 = ["veteran", "expert"];
const CODEX_RE = /codex|кодекс/i;

/** Есть ли у командира Forbidden Lore (Codex Astartes) +20 и выше. */
function hasCodexLore20(giver) {
  const fl = giver?.system?.groupSkills?.forbiddenLore;
  return Array.isArray(fl) && fl.some(e => (e?.specKey === "codexAstartes" || CODEX_RE.test(String(e?.specialty || e?.name || "")))
    && RANK_AT_LEAST_20.includes(e?.rank));
}

/**
 * Поправка Успехов полученной Короткой Команды по Культуре получателя.
 * @param {object} recipient подчинённый (его Культура)
 * @param {{giver?:object, cohesion?:number}} [o] командир узла и Слаженность Отряда
 * @returns {{mod:number, label:string}}
 */
export function shortCommandCultureMod(recipient, { giver = null, cohesion = 0 } = {}) {
  const key = cultureKeyOf(recipient);
  if (SHORT_MINUS_NO_IRON.includes(key)) {
    const iron = [...(giver?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Iron Discipline"));
    return iron ? { mod: 0, label: "" } : { mod: -2, label: "Культура: −2 Успеха — у командира нет Iron Discipline" };
  }
  if (key === "VII/hammersofdorn") return hasCodexLore20(giver)
    ? { mod: 2, label: "Культура Молотов Дорна: +2 Успеха" } : { mod: 0, label: "" };
  if (key === "XVI" && (Number(cohesion) || 0) >= 30) return { mod: 2, label: "Культура Чёрного Легиона: +2 Успеха" };
  return { mod: 0, label: "" };
}

/** Успехи Короткой Команды после поправки Культуры: провал остаётся 0, минимум при успехе — 1. */
export function shortCommandSuccesses(sux, mod) {
  if (!(Number(sux) > 0)) return 0;
  return Math.max(1, Number(sux) + (Number(mod) || 0));
}

/** Короткая Команда узла глазами получателя (поправка Культуры к successes). */
export function shortForRecipient(short, recipient, { giver = null, cohesion = 0 } = {}) {
  if (!short?.active) return short ?? {};
  const { mod } = shortCommandCultureMod(recipient, { giver, cohesion });
  return mod ? { ...short, successes: shortCommandSuccesses(short.successes, mod) } : short;
}
