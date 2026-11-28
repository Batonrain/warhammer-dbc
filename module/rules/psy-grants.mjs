// module/rules/psy-grants.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Выдачи психосилы следуют за её активностью (core-6 6a). Черту/Талант/
//  снаряжение запись Конструктора на психосиле выдаёт, пока сила активна
//  (apps/effects.mjs::isItemActive — поддержание или срок rules/psy-duration.mjs).
//  Раньше включение поддержания пересобирало только ActiveEffect — Камнеходец
//  не получал Burrower вовсе. Хук warhammer-dbc.mjs зовёт пересинхронизацию по
//  psyMechanicsChange; Черта с рейтингом от эPR каста («Burrower (PR)»,
//  «Unnatural T (+PR)») при новом эPR выдаётся заново — psyGrantsToRegrant:
//  эффект Черты-шаблона масштабируется только при выдаче (rescaleTraitByRating),
//  правка одного system.rating его не двигает. Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { mechFormulaTotalSafe } from "./mech-formula.mjs";

const NS = "warhammer-dbc";

/**
 * Требует ли правка психосилы пересинхронизации её механики.
 * epr — сменился эPR каста (формулы «pr» долговечных записей и рейтинги Черт).
 * @returns {{sync: boolean, epr: boolean}}
 */
export function psyMechanicsChange(changed) {
  const s = changed?.system ?? {};
  const f = changed?.flags?.[NS] ?? {};
  const epr = s.sustainedEpr !== undefined;
  const timed = Object.keys(f).some(k => k === "psyTimed" || k === "-=psyTimed");
  return { sync: epr || s.isSustained !== undefined || timed, epr };
}

/**
 * id выданных Черт, чей рейтинг разошёлся с формулой при данных rd (mechItemRollData):
 * их надо снять и выдать заново. entries — прямые записи выдачи силы; granted — выданные ею предметы.
 */
export function psyGrantsToRegrant(entries, granted, rd) {
  const byId = new Map((entries ?? [])
    .filter(e => e?.kind === "trait" && e.rating !== "" && e.rating != null).map(e => [e.id, e]));
  const out = [];
  for (const g of granted ?? []) {
    const e = byId.get(g?.flags?.[NS]?.abilityEntryId);
    if (!e || !g.system || !("rating" in g.system)) continue;
    const r = mechFormulaTotalSafe(e.rating, rd);
    if (Number(g.system.rating) !== Number(r)) out.push(g.id);
  }
  return out;
}
