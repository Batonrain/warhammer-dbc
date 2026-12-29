// module/rules/wulfen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Проклятье Вульфена (VI Космические Волки, Основная книга, «Черты Легионов»;
//  М3В, Сергей 26.12). Лоялисту пороги мутации не дают мутаций, а делают облик
//  звериным; на 100 Порчи он становится не Хаоситом, а Вульфеном: Digitigrade (2),
//  Unnatural S/T/A (+2), Deadly Natural Weapons (3, Когти, Укус), Чёрный Панцирь
//  теряет связь с бронёй, броня только своя (+1 R), −20 на тесты речи. Хаосита в
//  Вульфена превращает первая мутация. Заразно: Волк рядом с Вульфеном хоть раз в
//  сутки — 1 Порчи. Покровительство Бога или Одержимость подавляют оба проклятья
//  легиона (rules/earth-curse.mjs::earthCurseSuppressed).
//
//  Метка превращения — Черта «Wulfen / Вульфен» на листе: её читают правило −20
//  речи (library/legion-cultures.mjs, hasTrait) и rules/predicates.mjs::hasBlackCarapace.
//  Чистый модуль: карточки и выдача — combat/wulfen.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { hasEarthCurse, earthCurseSuppressed } from "./earth-curse.mjs";
import { INTEGRAL_CHOSEN_FLAG } from "./integral-rating.mjs";

export const WULFEN_TRAIT = "Wulfen";
export const WULFEN_FLAG = "wulfen";
export const WULFEN_TRAIT_ID = "WulfenCurseTrt01";   // Черта-метка в паке traits

/** Черты превращения: _id в паке traits и поправки поверх записи пака. */
export const WULFEN_GRANTS = [
  { id: "fhVhZ7K5XS77irv9", label: "Digitigrade (2)", system: { rating: 2 } },
  { id: "rSU3EzCeVbGZU8mv", label: "Unnatural S (+2)", system: { rating: 2, effects: { charBonusStat: "s", charBonusValue: 2 } } },
  { id: "j0Xv1MHT9vPrGRXc", label: "Unnatural T (+2)" },
  { id: "0zmGhvlJeH3sYKEY", label: "Unnatural A (+2)" },
  // Атаки названы книгой — записи Механики «Когти» и «Укус» отмечены сразу, окно «какие атаки есть» не спрашивает.
  { id: "izr4BASd4MVkw3Cm", label: "Deadly Natural Weapons (3, Когти, Укус)", system: { rating: 3 },
    flags: { [INTEGRAL_CHOSEN_FLAG]: ["MdAKKPWWE2aYVHza", "5lMWKz2czZv3rhxk"] } }
];

export const WULFEN_BENEFIT = "Проклятье Вульфена: рост на пару голов (в пределах Размера 1), Чёрный Панцирь не даёт связи с бронёй, "
  + "броня — только изготовленная под Вульфена (+1 R), −20 на тесты, связанные с речью. Заразно: Космический Волк рядом хоть раз в сутки получает 1 Порчи.";

/**
 * Данные Черты превращения из записи пака (чистая): поправки поверх system, и тот же бонус —
 * в перенесённом эффекте (лист у migratedEffect читает эффект, не старое поле; образец —
 * combat/lorentic-doctrine.mjs::lorenticTraitData).
 */
export function wulfenGrantData(source, grant) {
  const data = structuredClone(source);
  delete data._id; delete data._key;
  const bonus = grant.system?.effects?.charBonusValue;
  for (const e of data.effects ?? []) {
    delete e._id; delete e._key;
    if (bonus != null) for (const c of e.system?.changes ?? []) c.value = bonus;
  }
  const g = grant.system ?? {};
  data.system = { ...data.system, ...g, effects: { ...data.system?.effects, ...g.effects }, source: "Проклятье Вульфена" };
  if (grant.flags) data.flags = { ...data.flags, "warhammer-dbc": { ...data.flags?.["warhammer-dbc"], ...grant.flags } };
  return data;
}

/** Проклятье Вульфена есть (геносемя VI). */
export const hasWulfenCurse = hasEarthCurse;

export function isWulfen(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, WULFEN_TRAIT));
}

/** Проклятье действует: геносемя VI, не подавлено, ещё не Вульфен. */
export function wulfenCurseActive(actor) {
  return hasWulfenCurse(actor) && !earthCurseSuppressed(actor) && !isWulfen(actor);
}

/** Лоялист-Волк: порог мутации — без мутации, облик звереет. */
export function wulfenThresholdBestial(actor) {
  return actor?.system?.alignment === "loyalist" && hasWulfenCurse(actor) && !earthCurseSuppressed(actor);
}

/** Хаосит-Волк без мутаций: первая мутация — превращение в Вульфена. */
export function wulfenInsteadOfMutation(actor, ownMutationCount) {
  return actor?.system?.alignment !== "loyalist" && wulfenCurseActive(actor) && !(Number(ownMutationCount) > 0);
}

/** Кто из Волков рядом с Вульфеном может заразиться: VI, не подавлено, не Вульфен, не сам. */
export function wulfenContagionTargets(wulfen, others) {
  return [...(others ?? [])].filter(a => a && a !== wulfen && a.uuid !== wulfen?.uuid && wulfenCurseActive(a));
}
