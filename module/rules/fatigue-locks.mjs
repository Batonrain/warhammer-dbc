// module/rules/fatigue-locks.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Замок Усталости» (core-11, Основная книга, «Опасности» стр. 483 и
//  «Болезни» стр. 470–472): Усталость, которую нельзя снять, пока не
//  кончился её источник.
//
//  Книга повторяет оборот в шести местах:
//  - жажда — «1 Усталости, которую можно будет снять, только когда он
//    основательно напьется»; голод — «…когда он основательно наестся»;
//  - жара — «нельзя снять отдыхом или медитацией, пока персонаж не покинет
//    зону жары»; холод — «Ни Усталость, ни урон в Т нельзя снять, пока
//    персонаж не отогреется»;
//  - недосыпание — «проснуться с 1 Усталости, которую нельзя снять отдыхом»;
//  - болезни (Лёгкая, Тяжёлая) — «1 уровень Усталости, который не может быть
//    снят до окончания болезни».
//
//  Устройство — тем же приёмом, что уже работал у Гангрены (rules/
//  character.mjs, wdbc-x1nz.2.96): замок — надбавка ПОВЕРХ хранимой
//  fatigue.value, а не пол. Хранимое число по-прежнему снимают отдых, сон,
//  препараты и Таланты; замок они не видят и снять не могут. Действующая
//  Усталость = value + сумма замков; по ней считаются штраф −10, порог
//  обморока и тег на листе.
//
//  Где живут замки:
//  - хранимые — flags.warhammer-dbc.fatigueLocks = { источник: число }
//    (жажда, голод, сон, жара, холод: копятся от провалов тестов);
//  - живые — пока стоит источник: Гангрена (Состояние) и болезнь с полем
//    system.fatigueLock (предмет болезни на акторе). Их не пишут и не снимают:
//    ушёл источник — ушла и надбавка.
//
//  Снятие хранимого замка (releaseFatigueLockFields) — не стирание: книга
//  говорит «можно будет снять, когда напьётся», то есть Усталость остаётся и
//  дальше снимается отдыхом как обычная. Поэтому замок переходит в
//  fatigue.value одним патчем — действующая Усталость не меняется, обморок не
//  рвётся. Вместе с ним «оттаивает» урон в Характеристики, запертый тем же
//  источником (порции charLossPortions с полем lock, rules/char-loss.mjs):
//  жажда — «урон… не может быть вылечен… пока не снята Усталость от жажды»,
//  холод — «ни урон в Т нельзя снять, пока не отогреется».
//
//  Чистый модуль: без Foundry, без импортов из листа — его читают
//  rules/situational.mjs и rules/character.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { isItemActive } from "../apps/effects.mjs";

const NS = "warhammer-dbc";
export const FATIGUE_LOCK_FLAG = "fatigueLocks";
const SECONDS_PER_HOUR = 3600;

/** Подписи источников (для карточек и подсказок). */
export const FATIGUE_LOCK_LABELS = {
  thirst: "жажда",
  hunger: "голод",
  sleep: "недосыпание",
  heat: "жара",
  cold: "холод",
  gangrene: "Гангрена"
};

/** Источники, при которых обморок от Усталости не проходит сам (жара, холод). */
export const FAINT_HOLDING_LOCKS = ["heat", "cold"];

const int = v => Math.max(0, Math.round(Number(v) || 0));

/** Хранимые замки актора: { источник: число>0 }. */
export function storedFatigueLocks(actor) {
  const raw = actor?.getFlag?.(NS, FATIGUE_LOCK_FLAG) ?? actor?.flags?.[NS]?.[FATIGUE_LOCK_FLAG];
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) if (int(v) > 0) out[k] = int(v);
  return out;
}

/**
 * Болезнь действует: включена (active) и не погашена иммунитетом носителя
 * (Метка Нургла — «покровительство Нургла игнорирует», apps/effects.mjs).
 */
function diseaseActive(item) {
  return item?.type === "disease" && !!item.system?.active && isItemActive(item);
}

/** Предмет болезни держит замок Усталости, пока лежит на акторе и действует. */
function diseaseLockOf(item) {
  return diseaseActive(item) ? int(item.system?.fatigueLock) : 0;
}

/**
 * Что болезни делают со снятием Усталости (core-11 п.2):
 * keepLast — «не может никак снять последний уровень Усталости» (Гниль
 * Нургла и родня); noRemoval и faintIsDeath — Вздох Смерти.
 * @returns {{keepLast:boolean, noRemoval:boolean, faintIsDeath:boolean, source:string}}
 */
export function diseaseFatigueRules(actor) {
  const out = { keepLast: false, noRemoval: false, faintIsDeath: false, source: "" };
  for (const item of actor?.items ?? []) {
    if (!diseaseActive(item)) continue;
    const s = item.system;
    if (s.fatigueKeepLast) { out.keepLast = true; out.source ||= item.name; }
    if (s.fatigueNoRemoval) { out.noRemoval = true; out.source = item.name; }
    if (s.faintIsDeath) out.faintIsDeath = true;
  }
  return out;
}

/** Живые замки: пока стоит источник. { источник: число>0 }. */
export function liveFatigueLocks(actor) {
  const out = {};
  if (actor?.system?.conditions?.gangrene) out.gangrene = 1;
  for (const item of actor?.items ?? []) {
    const n = diseaseLockOf(item);
    if (n) out[`disease:${item.id}`] = n;
  }
  return out;
}

/** Все замки (хранимые и живые). */
export function fatigueLocks(actor) {
  return { ...storedFatigueLocks(actor), ...liveFatigueLocks(actor) };
}

/** Сколько Усталости заперто — надбавка к хранимой. */
export function fatigueLockTotal(actor) {
  return Object.values(fatigueLocks(actor)).reduce((s, n) => s + n, 0);
}

/** Держит ли замок обморок (жара/холод): «не может прийти в себя, пока не покинет жару». */
export function faintHeldByLock(actor) {
  const locks = storedFatigueLocks(actor);
  return FAINT_HOLDING_LOCKS.some(k => locks[k] > 0);
}

/** Патч «добавить n к замку источника» (без порога обморока — его считает fatigueChangeFields). */
export function lockFatigueFields(actor, key, n = 1) {
  const cur = storedFatigueLocks(actor)[key] || 0;
  return { [`flags.${NS}.${FATIGUE_LOCK_FLAG}.${key}`]: cur + int(n) };
}

/**
 * Патч «источник кончился»: замок переходит в обычную Усталость, запертые им
 * порции урона в Характеристики снова восстанавливаются (отсчёт — с этого
 * момента, а не задним числом). Пустой патч — снимать нечего.
 * @param {object} actor
 * @param {string|string[]} keys источник или несколько разом (сон снимает и
 *   «sleep», и «sleepW» — урон в W от недосыпания)
 * @param {number} [worldTime]
 * @returns {{patch: object, released: number, portions: number}}
 */
export function releaseFatigueLockFields(actor, keys, worldTime = 0) {
  const list0 = Array.isArray(keys) ? keys : [keys];
  const patch = {};
  const stored = storedFatigueLocks(actor);
  let released = 0;
  for (const key of list0) {
    if (!stored[key]) continue;
    released += stored[key];
    // Ноль, а не удаление ключа: storedFatigueLocks пропускает нули, а запись
    // числа не зависит от синтаксиса удаления ключей ядра.
    patch[`flags.${NS}.${FATIGUE_LOCK_FLAG}.${key}`] = 0;
  }
  if (released) patch["system.fatigue.value"] = int(actor?.system?.fatigue?.value) + released;
  let portions = 0;
  const list = Array.isArray(actor?.system?.charLossPortions) ? actor.system.charLossPortions : null;
  if (list?.some(p => list0.includes(p?.lock))) {
    patch["system.charLossPortions"] = list.map(p => {
      if (!list0.includes(p?.lock)) return p;
      portions++;
      const { lock, ...rest } = p;
      const hours = Number(rest.hours) || 0;
      return hours > 0
        ? { ...rest, at: Math.max(Number(worldTime) + hours * SECONDS_PER_HOUR, Number(rest.until) || 0) }
        : rest;
    });
  }
  return { patch, released, portions };
}

/** Строка «заперто: жажда 1, жара 2» — для карточек и подсказки на листе. */
export function fatigueLockSummary(actor) {
  return Object.entries(fatigueLocks(actor)).map(([k, n]) => {
    const label = FATIGUE_LOCK_LABELS[k]
      ?? (k.startsWith("disease:") ? (actor?.items?.get?.(k.slice(8))?.name ?? "болезнь") : k);
    return `${label} ${n}`;
  }).join(", ");
}
