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
