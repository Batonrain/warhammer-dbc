// module/rules/psy-summons.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы-призывы (core) — чистая часть. Foundry — combat/psy-summons.mjs.
//   • Тёмный Призыв: ритуал призыва хранится в душе (записи копилки отложенных
//     призывов, kind "soul", без срока) или низшие демоны без ритуала (W−50);
//   • Арсенал и Зов: меченые предметы и их призыв в руку / на себя.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { delayedSummonsOf } from "./delayed-summon.mjs";

const NS = "warhammer-dbc";
const n = v => Number(v) || 0;

export const PSY_SUMMONS = Object.freeze({ "Dark Summoning": "darkSummoning", "Arsenal": "arsenal", "Call": "call" });
export function psySummonOf(item) {
  if (item?.type !== "psychicPower") return "";
  for (const [name, key] of Object.entries(PSY_SUMMONS)) if (itemHasName(item, name)) return key;
  return "";
}

// ── Тёмный Призыв ───────────────────────────────────────────────────────────

/** Демоны Бестиария по ранжиру книги (тест сверяет с packs-src/bestiary). */
export const LESSER_DAEMONS = ["Кровопускатель", "Катарт", "Чумонос", "Демонетка", "Синий Ужас", "Розовый Ужас", "Тварь Ночи", "Фурия"];
export const SOUL_WEIGHTS = Object.freeze({
  2: ["Гончая Плоти", "Паланкин Нургла", "Гнильная Муха", "Скакун Слаанеш", "Диск Тзинча", "Крикун"],
  3: ["Джаггернаут", "Тварь Нургла", "Чумная Жаба", "Изверг Слаанеш", "Возвышенный Огневик", "Огневик"],
  5: ["Герольд Кхорна", "Герольд Пантеона", "Герольд Нургла", "Герольд Слаанеш", "Герольд Тзинча"]
});
const ru = name => String(name ?? "").split(" / ").at(-1).trim().toLowerCase();

/** Во сколько демонов книга считает одного такого: низший 1, низший зверь 2, высший зверь 3, герольд 5. */
export function soulWeight(name) {
  for (const [w, list] of Object.entries(SOUL_WEIGHTS)) if (list.some(x => x.toLowerCase() === ru(name))) return Number(w);
  return 1;
}

/** Сколько мест в душе занимает запись: Презреннейшие — по Успехам, Воинство — по числу демонов, прочие — один. */
export function soulLoad(entry) {
  const w = soulWeight(entry?.demonName), s = Math.max(1, n(entry?.successes));
  if (entry?.budget === "vilest") return Math.min(20, s) * w;
  if (entry?.budget === "host") return Math.max(1, Math.min(20, Math.floor(s / (w === 3 ? 2 : 1)))) * w;
  return w;
}

export const soulCapacity = actor => n(actor?.system?.characteristics?.wp?.bonus) + n(actor?.system?.corruptionBonus);
export const soulEntries = actor => delayedSummonsOf(actor).filter(e => e.kind === "soul");
/** Отложенные ритуалы, которые можно забрать в душу, и сколько ещё влезет. */
export const ritualEntries = actor => delayedSummonsOf(actor).filter(e => e.kind === "ritual");
export const soulRoom = actor => soulCapacity(actor) - soulEntries(actor).reduce((s, e) => s + soulLoad(e), 0);

// ── Арсенал и Зов ───────────────────────────────────────────────────────────

/** Метка на предмете: { caster, power } — uuid псайкера и ключ силы. */
export const MARK_FLAG = "psyMark";
export const markOf = item => item?.flags?.[NS]?.[MARK_FLAG] ?? null;
export const isMarkedBy = (item, actor, key) => markOf(item)?.caster === actor?.uuid && markOf(item)?.power === key;

const CARRIED = ["weapon", "armor", "gear", "ammo", "forcefield", "drug", "tool"];
export const MARKABLE = item => CARRIED.includes(item?.type) && !item?.flags?.[NS]?.summonedBy;
/** Сколько предметов держит метки: Арсенал — Inf.b, Зов — один. */
export const markLimit = (key, actor) => (key === "call" ? 1 : Math.max(0, n(actor?.system?.characteristics?.inf?.bonus)));

/** Меченые этим псайкером предметы на списке акторов: [{ owner, item }]. */
export function markedItems(actor, key, actors) {
  const out = [], seen = new Set();
  for (const a of actors ?? []) {
    if (!a?.uuid || seen.has(a.uuid)) continue;
    seen.add(a.uuid);
    for (const item of a.items ?? []) if (isMarkedBy(item, actor, key)) out.push({ owner: a, item });
  }
  return out;
}

/** Правка призванного предмета: в руке / надет. */
export function calledPatch(item) {
  const s = item?.system ?? {}, out = {};
  if ("equipped" in s) out["system.equipped"] = true;
  if ("stored" in s) out["system.stored"] = false;
  return out;
}
/** Призвана броня — прежняя надетая уходит на разгрузку. */
export const displacedArmour = (actor, item) => (item?.type !== "armor" ? []
  : [...(actor?.items ?? [])].filter(i => i.type === "armor" && i.id !== item.id && i.system?.equipped));
