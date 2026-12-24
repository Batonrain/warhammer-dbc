// module/rules/outcast-aptitude.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Склонность Пути Изгоя (Книга Аэльдари, pdf 33): «Покуда персонаж следует
//  этому пути, он получает дополнительную Склонность. Когда он перестает
//  следовать этом пути и теряет дополнительную склонность – он не ведет пересчет
//  опыта, независимо от обычных правил».
//
//  Флаг актора { key, kept }. key — какую из Склонностей дал Путь. kept — что
//  было куплено, когда персонаж её потерял: эти ступени и дальше стоят так,
//  будто Склонность на месте, при любом пересчёте (сменился бог, привязка,
//  другая Склонность). Новое покупается по обычной цене.
//
//  Ступени лежат парами [что, сколько], а не ключами объекта: в названии
//  специализации бывает точка, а Foundry разворачивает такие ключи в пути.
// ════════════════════════════════════════════════════════════════════════════

import { CHAR_IMP_STEPS_ORDER } from "./legion-culture-grants.mjs";
import { rankIndex } from "./duplicate-grants.mjs";

const NS = "warhammer-dbc";
export const OUTCAST_FLAG = "outcastAptitude";
export const OUTCAST_PATH = "outcast";

const outcastOf = actor => ({ key: "", kept: [], ...actor?.flags?.[NS]?.[OUTCAST_FLAG] });

/** Склонность, которую сейчас даёт Путь Изгоя ("" — не отмечена). */
export const outcastAptitude = actor => outcastOf(actor).key;
/** Есть ли Путь Изгоя среди Путей. */
export const followsOutcast = paths => Object.values(paths ?? {}).some(p => p?.key === OUTCAST_PATH);

/** Имя ступени в памяти: Характеристика, Навык, запись Группы или Талант. */
export const stepId = (scope, ...parts) => [scope, ...parts].join(":");

function boughtSteps(actor) {
  const { characteristics = {}, skills = {}, groupSkills = {} } = actor.system;
  return [
    ...Object.entries(characteristics).map(([k, c]) => [stepId("char", k), CHAR_IMP_STEPS_ORDER.indexOf(c?.improvement)]),
    ...Object.entries(skills).map(([k, s]) => [stepId("skill", k), rankIndex(s?.rank)]),
    ...Object.entries(groupSkills).flatMap(([g, list]) => (Array.isArray(list) ? list : []).map(e => [stepId("group", g, e?.specialty), rankIndex(e?.rank)])),
    ...[...(actor.items ?? [])].filter(i => i.type === "talent" && i.system?.purchased).map(i => [stepId("talent", i.id), 1])
  ].filter(([, n]) => n > 0);
}

/** Склонности, по которым считается ступень step (0 — первая): для купленной на Пути — вместе с потерянной. */
export function aptitudesForStep(actor, apts, id, step = 0) {
  const lost = outcastOf(actor).kept.filter(k => k.steps.some(([what, n]) => what === id && step < n)).map(k => k.key);
  return lost.length ? new Set([...apts, ...lost]) : apts;
}

/**
 * Что станет с меткой Пути при новом наборе. pathKey — какую Склонность даёт
 * Путь теперь; прежняя ушла, а новой нет — персонаж сошёл с Пути.
 * @returns {{flag: ?object, keepsPrices: boolean}} flag — null, если писать нечего;
 *   keepsPrices — ушла только Склонность Пути: пересчёта нет совсем
 */
export function outcastAfter(actor, next, pathKey = outcastAptitude(actor)) {
  const { key, kept } = outcastOf(actor);
  const nextKey = next.includes(pathKey) ? pathKey : "";
  const left = !!key && !nextKey && !next.includes(key);
  const rest = Object.values(actor.system.aptitudes ?? {}).filter(k => k !== key);
  return {
    flag: nextKey === key ? null : { key: nextKey, kept: left ? [...kept, { key, steps: boughtSteps(actor) }] : kept },
    keepsPrices: left && rest.length === next.length && rest.every(k => next.includes(k))
  };
}

/** Тот же персонаж с другой меткой Пути: только чтобы спросить цены. */
export const withOutcast = (actor, flag) => !flag ? actor
  : Object.create(actor, { flags: { value: { ...actor.flags, [NS]: { ...actor.flags?.[NS], [OUTCAST_FLAG]: flag } } } });
