// module/rules/logis-data.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Логис-Данные (ЛД) — core стр. 386, Logis Input / Логис Ввод: «накапливает
//  ЛД о всех динамических объектах … 1 ЛД на объект, первый раз в Ход, когда тот
//  оказывается в пределах его зрения или других сенсоров. Максимум … равен
//  уровню продвижения Навыка Logic: +0 – 1, +10 – 2, +20 – 3, +30 – 4,
//  Mastery – 5. … Все ЛД теряются, когда это Техночудо выходит из Процессов».
//
//  Когда начислять — решение Сергея 01.12 (вариант 1): в начале Хода жреца
//  +1 ЛД каждому видимому врагу, раз в Раунд на врага.
//
//  Хранение — словарь на техножреце flags.warhammer-dbc.logisData =
//  { [ключ]: { uuid, name, n, round } }; ключ — uuid актора цели без точек
//  (иначе Foundry развернёт флаг во вложенные поля). Чистый модуль без Foundry:
//  начисление — combat/logis-data.mjs, траты — sheets/tabs/tech.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { actorHasMasteryFor } from "./mastery.mjs";

export const LOGIS_FLAG = "logisData";

/** Уровень Logic → потолок ЛД на объект. Без Навыка уровня нет — 0. */
const CAP_BY_RANK = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };

export function logisCap(actor) {
  if (actorHasMasteryFor(actor, { skill: "logic" })) return 5;
  return CAP_BY_RANK[actor?.system?.skills?.logic?.rank ?? "untrained"] ?? 0;
}

const techPowers = (actor, ...names) =>
  [...(actor?.items ?? [])].filter(i => i?.type === "techPower" && names.some(n => itemHasName(i, n)));

/** Логис Ввод в Процессах — копит ЛД. */
export const isLogisInput = item => itemHasName(item, "Logis Input") || itemHasName(item, "Логис Ввод");
export const hasLogisInput = actor => techPowers(actor, "Logis Input", "Логис Ввод").some(i => !!i.system?.sustained);

/** Ключ словаря: uuid без точек. */
export const logisKey = uuid => String(uuid ?? "").replace(/\./g, "_");

/** Сколько ЛД на объект. */
export function logisCount(map, uuid) {
  return Math.max(0, Number(map?.[logisKey(uuid)]?.n) || 0);
}

/**
 * Строка «ЛД на выделенной цели» вкладки ТЕХ (макет UI, одобрен Сергеем 01.12):
 * { name, n, cap, pips: [{on}]×cap } или null (цели нет или это сам жрец).
 */
export function logisTargetLine(map, target, cap, selfUuid = "") {
  if (!target?.uuid || target.uuid === selfUuid) return null;
  const c = Math.max(0, Number(cap) || 0);
  const n = Math.min(c || Infinity, logisCount(map, target.uuid));
  return { name: target.name ?? "", n, cap: c, pips: Array.from({ length: c }, (_, i) => ({ on: i < n })) };
}

/** Запись о самом жреце (остаток максимума до начала Хода) — не «накопленный объект». */
export const logisIsSelf = e => !!e?.self;

/** Сколько объектов с накопленными ЛД. */
export function logisTotal(map) {
  return Object.values(map ?? {}).filter(e => !logisIsSelf(e) && (Number(e?.n) || 0) > 0).length;
}

/** Словарь с записью о самом жреце (максимум ЛД), если её ещё нет. */
export function logisSeedSelf(map, uuid, cap) {
  const k = logisKey(uuid);
  return map?.[k] ? map : { ...(map ?? {}), [k]: { uuid, name: "сам", n: Math.max(0, Number(cap) || 0), round: "", self: true } };
}

/** Начало Хода жреца: ЛД на себя снова максимальны. */
export function logisDropSelf(map) {
  return Object.fromEntries(Object.entries(map ?? {}).filter(([, e]) => !logisIsSelf(e)));
}

/**
 * Начисление в начале Хода: +1 каждому из targets ({uuid, name}), не выше cap,
 * не чаще раза в Раунд на объект (roundKey — «бой:раунд»).
 * @returns {{map: object, gained: Array<{uuid:string, name:string, n:number}>}}
 */
export function logisGainPlan(map, targets, cap, roundKey) {
  const next = { ...(map ?? {}) };
  const gained = [];
  const top = Math.max(0, Number(cap) || 0);
  for (const t of targets ?? []) {
    if (!t?.uuid) continue;
    const k = logisKey(t.uuid);
    const cur = next[k] ?? { uuid: t.uuid, name: t.name ?? "", n: 0, round: "" };
    if (cur.round === roundKey) continue;
    const n = Math.min(top, (Number(cur.n) || 0) + 1);
    next[k] = { uuid: t.uuid, name: t.name ?? cur.name ?? "", n, round: roundKey };
    if (n > (Number(cur.n) || 0)) gained.push({ uuid: t.uuid, name: next[k].name, n });
  }
  return { map: next, gained };
}

/** Добавить ЛД объекту (фокус), не выше cap. */
export function logisAddPlan(map, target, amount, cap) {
  const next = { ...(map ?? {}) };
  const k = logisKey(target.uuid);
  const cur = next[k] ?? { uuid: target.uuid, name: target.name ?? "", n: 0, round: "" };
  next[k] = { ...cur, name: target.name ?? cur.name, n: Math.min(Math.max(0, Number(cap) || 0), (Number(cur.n) || 0) + (Number(amount) || 0)) };
  return next;
}

/** Списать k ЛД с объекта; не хватает — null. */
export function logisSpendPlan(map, uuid, k) {
  const have = logisCount(map, uuid);
  const need = Math.max(0, Number(k) || 0);
  if (need > have) return null;
  const key = logisKey(uuid);
  return { ...(map ?? {}), [key]: { ...map[key], n: have - need } };
}

/** Фокус (свободное действие, 1 ⚙, Logic(I)+0): +1 ЛД за 1-й, 4-й, 7-й и 10-й Успехи. */
export function logisFocusGain({ success = false, deg = 0 } = {}) {
  if (!success) return 0;
  return [1, 4, 7, 10].filter(s => (Number(deg) || 0) >= s).length;
}

/**
 * Чудеса Логис, читающие ЛД объекта, связанного с тестом (цели).
 * per — множитель к тесту активации (Logic(I)+per×ЛД); needs — без ЛД нельзя;
 * spend — сколько ЛД уходит (Ясность — 1, Логарифм — по выбору); bonusPer —
 * бонус к связанному тесту при Успехе (Рутина: +10×ЛД).
 */
export function logisMiracleSpec(item) {
  if (itemHasName(item, "Logis Routine") || itemHasName(item, "Логис Рутина")) return { key: "routine", per: 5, needs: false, spend: 0, bonusPer: 10 };
  if (itemHasName(item, "Logis Clarity") || itemHasName(item, "Логис Ясность")) return { key: "clarity", per: 5, needs: true, spend: 1, bonusPer: 0 };
  if (itemHasName(item, "Logis Clairvoyance") || itemHasName(item, "Логис Ясновидение")) return { key: "clairvoyance", per: 10, needs: true, spend: 0, bonusPer: 0 };
  if (itemHasName(item, "Logis Prophecy") || itemHasName(item, "Логис Пророчество")) return { key: "prophecy", per: 0, needs: true, spend: 0, bonusPer: 5 };
  if (itemHasName(item, "Logarithm of Certainty") || itemHasName(item, "Логарифм Определённости")) {
    return { key: "logarithm", per: 0, needs: true, spend: "choose", bonusPer: 0 };
  }
  return null;
}
