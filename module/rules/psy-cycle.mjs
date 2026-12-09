// module/rules/psy-cycle.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Цикл (X) (книга стр. 289, core-5 п.7в): «При её манифестации с эPR X+,
//  псайкер может выбрать не уменьшать свой тPR на поддержание этой психосилы.
//  Он может поддерживать не больше ½I.b (окр.▲) психосил „бесплатно“ за счёт
//  этого Типа». Выбор всегда выгоден — система берёт его сама. эPR каста —
//  system.sustainedEpr (пишет sheets/tabs/psychic.mjs при манифестации).
//  Читатель: rules/character.mjs (цена поддержания в тPR). Сила, уже
//  бесплатная по Ране в Реальности, второй раз не вычитается. Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { woundSustainSplit } from "./wound-in-reality.mjs";

const NS = "warhammer-dbc";
const costOf = p => Math.max(0, Number(p?.system?.sustainCost ?? 1) || 0);

/** Лимит бесплатных по Циклу: ½I.b, окр. вверх. */
export function cycleFreeLimit(actor) {
  return Math.ceil((Number(actor?.system?.characteristics?.int?.bonus) || 0) / 2);
}

/** Поддерживаемые силы, которые Цикл держит бесплатно (в пределах лимита). */
export function cycleFreePowers(actor) {
  // Из Цикла выпадают только силы, РЕАЛЬНО бесплатные по Ране в Реальности: помеченная,
  // но сверх Cor.b (при Cor.b 0 — любая) платная и остаётся в Цикле (Sahara cor-b-0).
  const woundFree = new Set(woundSustainSplit(actor).freeIds);
  const eligible = [...(actor?.items ?? [])].filter(p => p?.type === "psychicPower" && p.system?.isSustained
    && Number(p.system?.cycle) > 0 && Number(p.system?.sustainedEpr) >= Number(p.system.cycle)
    && !woundFree.has(p.id));
  return eligible.slice(0, cycleFreeLimit(actor));
}

/** Сколько PR поддержания Цикл снимает с тPR. */
export function cycleFreeCost(actor) {
  return cycleFreePowers(actor).reduce((n, p) => n + costOf(p), 0);
}
