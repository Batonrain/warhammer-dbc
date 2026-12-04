// module/rules/delayed-summon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Отложенный призыв (core стр. 395; справка Аудита «Отложенный призыв»,
//  решение Сергея 29.11) — чистые правила.
//
//  Книга (Призыв Низшего Демона, Великого Зверя, Презреннейших, Воинства Богов):
//  «Главный Ритуалист может поддерживать успешный ритуал незавершенным в течение
//  до I.b часов, оттягивая его результат до нужного момента». Призыв
//  Демонического Владыки такой строки не имеет.
//  Срок вышел (решение Сергея 29.11: книга молчит) — ритуал срывается без
//  последствий, демон уходит в Варп: ни Порчи, ни Феноменов, ни Отвращения.
//
//  Копилка — flags.warhammer-dbc.delayedSummons на ритуалисте: список
//  { id, demonName, successes, budget, startDestabilize, until, ritualName, kind }.
//  kind: "ritual" (срок I.b часов); "xanite" — Ксанитские Врата (core стр. 391:
//  любой ритуал призыва с участием техножреца, запись на ТЕХНОЖРЕЦЕ, без срока,
//  выпуск активацией Славословия); "bottle" — Ад в Бутылке (стр. 398, rules/hell-bottle.mjs).
//
//  Чистый модуль: без Foundry.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

const NS = "warhammer-dbc";
export const DELAYED_SUMMONS_FLAG = "delayedSummons";
export const SECONDS_PER_HOUR = 3600;
/** Ритуалы, которые книга разрешает отложить (английская половина имени). */
export const DELAYABLE_RITUALS = [
  "Summoning of the Lesser Daemon", "Summoning of the Great Beast", "Summoning of the Vilest", "Summoning of the Host of the Gods"
];

const enOf = name => String(name ?? "").split("/")[0].trim();

/** Можно ли отложить этот ритуал. */
export const isDelayableRitual = item => DELAYABLE_RITUALS.includes(enOf(item?.name));

/** Копилка актора. */
export const delayedSummonsOf = actor => {
  const v = actor?.flags?.[NS]?.[DELAYED_SUMMONS_FLAG];
  return Array.isArray(v) ? v : [];
};

/** Ксанитские Врата актора (Техночудо) или null. */
export const xaniteGateOf = actor => [...(actor?.items ?? [])].find(i => i?.type === "techPower" && itemHasName(i, "Xanite Gate")) ?? null;

/** Запертая запись (поля запроса сокета чистятся здесь же). */
export function xaniteEntry(id, op = {}) {
  const entry = delayedSummonEntry({ id, demonName: String(op.demonName ?? "").slice(0, 200), successes: Math.min(30, Number(op.successes) || 1),
    budget: ["vilest", "host"].includes(op.budget) ? op.budget : "", startDestabilize: destabilizeValue(op.startDestabilize),
    ritualName: String(op.ritualName ?? "").slice(0, 200), until: null, kind: "xanite" });
  const mods = (Array.isArray(op.dominionMods) ? op.dominionMods : []).slice(0, 20)
    .map(m => ({ label: String(m?.label ?? "").slice(0, 100), val: Number(m?.val) || 0 }));
  return { ...entry, dominionMods: mods };
}

/** Срок: сейчас + I.b часов ритуалиста. */
export function delayUntil(actor, now = 0) {
  const ib = Math.max(0, Number(actor?.system?.characteristics?.int?.bonus) || 0);
  return (Number(now) || 0) + ib * SECONDS_PER_HOUR;
}

/** Новая запись копилки. */
/** true/false или "vessel" (Вселение в труп, срок в Днях) — строку не превращать в true. */
export const destabilizeValue = v => (v === "vessel" ? "vessel" : !!v);

export function delayedSummonEntry({ id, demonName, successes = 1, budget = "", startDestabilize = true, ritualName = "", until = null, kind = "ritual" }) {
  return { id: String(id), demonName: String(demonName ?? ""), successes: Math.max(1, Number(successes) || 1), budget: budget || "",
    startDestabilize: destabilizeValue(startDestabilize), ritualName: String(ritualName ?? ""), until: until == null ? null : Number(until), kind };
}

/** Разделить копилку: что живо, что истекло к моменту now (записи без срока не истекают). */
export function splitExpired(list, now = 0) {
  const t = Number(now) || 0;
  const live = [], expired = [];
  for (const e of list ?? []) ((e?.until != null && t > Number(e.until)) ? expired : live).push(e);
  return { live, expired };
}

/** Часов (окр.▲) до конца срока; null — бессрочная. */
export function hoursLeft(entry, now = 0) {
  if (entry?.until == null) return null;
  return Math.max(0, Math.ceil((Number(entry.until) - (Number(now) || 0)) / SECONDS_PER_HOUR));
}
