// module/rules/tempormortis.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Темпормортис (core стр. 256, «Инструменты») — чистые правила.
//  «Имеет 3 заряда и восстанавливает 1 заряд в час. Когда пользователь держит
//  это устройство в руке и подвергается атаке в рукопашной (в т.ч. выстрелу),
//  он может потратить 1 заряд и замедлить время вокруг атакующего: атака и все
//  остальные действия атакующего откладываются до конца следующего Хода
//  пользователя, после чего атакующий может отыграть оставшуюся часть своего
//  Хода. До конца действия этого эффекта атакующий считается имеющим Инициативу
//  1 в расчете всех механик, автоматически действует последним в расчете
//  одновременных действий, получает штраф –10 на все Избегания, и не может
//  совершать свободные атаки. Эффект прекращается досрочно, если пользователь и
//  атакующий по любой причине покидают базовый контакт (…), пользователь
//  выпускает Темпормортис из руки, или попадает в поле Haywire.
//  Poor.Q: 1. Good.Q: 5. Best.Q: 7.» (заряды)
//
//  Хранение:
//   • предмет — метка flags.warhammer-dbc.tempormortis (пак), заряды —
//     flags.warhammer-dbc.tempormortisCharges = { value, since } (worldTime, с);
//     нет флага — полный заряд. Восстановление считается лениво от since.
//   • замедление — на ДЕРЖАЩЕМ (он владелец, писать может сам, без ГМа):
//     flags.warhammer-dbc.tempormortisHold = { holds: [{ attackerUuid,
//     attackerName, ends }] }. ends — сколько концов Ходов держащего осталось
//     (потрачено в чужой Ход — 1, в свой — 2; тот же счёт, что
//     rules/until-turn-end.mjs). Атакующий метки не несёт: замедлен тот, на
//     кого указывает живое удержание любого держащего на сцене.
//
//  [допущение] «В руке» — инструмент при себе (не system.stored); отдельного
//  учёта рук у инструментов нет. [допущение] Базовый контакт проверяется, когда
//  у обоих есть токены на сцене; без токенов — считается сохранённым.
//  Инициатива 1 и «действует последним» — за столом (порядок Ходов в трекере
//  не переставляется: атакующий и так доигрывает Ход после конца Хода держащего).
//
//  Чистый модуль: без Foundry.
// ════════════════════════════════════════════════════════════════════════════

import { contactType } from "./tactical-map.mjs";
import { haywireFieldIntensity } from "./predicates.mjs";

const NS = "warhammer-dbc";
export const TEMPORMORTIS_FLAG = "tempormortis";
export const TEMPORMORTIS_CHARGES_FLAG = "tempormortisCharges";
export const TEMPORMORTIS_HOLD_FLAG = "tempormortisHold";
export const TEMPORMORTIS_EVASION = -10;
export const TEMPORMORTIS_REGEN_SECONDS = 3600;
const MAX_BY_QUALITY = { poor: 1, common: 3, good: 5, best: 7 };

/** Предмет — Темпормортис. */
export const isTempormortis = item => !!item?.flags?.[NS]?.[TEMPORMORTIS_FLAG];

/** Темпормортис в руке (при себе), или null. */
export function heldTempormortis(actor) {
  return [...(actor?.items ?? [])].find(i => isTempormortis(i) && !i.system?.stored) ?? null;
}

/** Предел зарядов по Качеству. */
export function tempormortisMax(item) {
  return MAX_BY_QUALITY[item?.system?.quality] ?? MAX_BY_QUALITY.common;
}

/** Заряды сейчас (с восстановлением +1 в час). */
export function tempormortisCharges(item, now = 0) {
  const max = tempormortisMax(item);
  const f = item?.flags?.[NS]?.[TEMPORMORTIS_CHARGES_FLAG];
  if (!f) return max;
  const regen = Math.max(0, Math.floor(((Number(now) || 0) - (Number(f.since) || 0)) / TEMPORMORTIS_REGEN_SECONDS));
  return Math.min(max, Math.max(0, Number(f.value) || 0) + regen);
}

/** Флаг зарядов после траты одного, или null — заряда нет. Начатый час восстановления сохраняется. */
export function tempormortisSpendFlag(item, now = 0) {
  const t = Number(now) || 0;
  const max = tempormortisMax(item);
  const cur = tempormortisCharges(item, t);
  if (cur < 1) return null;
  const f = item?.flags?.[NS]?.[TEMPORMORTIS_CHARGES_FLAG];
  let since = t;
  if (f && cur < max) {
    const regen = Math.floor((t - (Number(f.since) || 0)) / TEMPORMORTIS_REGEN_SECONDS);
    since = (Number(f.since) || 0) + Math.max(0, regen) * TEMPORMORTIS_REGEN_SECONDS;
  }
  return { value: cur - 1, since };
}

/** Добавить замедление атакующего (повторно на того же — срок не укорачивается). */
export function holdAdd(flag, { attackerUuid, attackerName = "" }, { ownTurn = false, combatId = "" } = {}) {
  const ends = ownTurn ? 2 : 1;
  const holds = [...(flag?.holds ?? [])].filter(h => h.attackerUuid !== attackerUuid);
  const prev = (flag?.holds ?? []).find(h => h.attackerUuid === attackerUuid);
  holds.push({ attackerUuid, attackerName, ends: Math.max(ends, Number(prev?.ends) || 0), ...(combatId ? { combatId } : {}) });
  return { holds };
}

/** Конец Хода держащего: { next (null — пусто), expired — снятые удержания }. */
export function holdStep(flag) {
  const next = [], expired = [];
  for (const h of flag?.holds ?? []) {
    const left = (Number(h.ends) || 0) - 1;
    if (left > 0) next.push({ ...h, ends: left });
    else expired.push(h);
  }
  return { next: next.length ? { holds: next } : null, expired };
}

/** Прямоугольник Базы токена в клетках (как combat/horde-tokens.mjs::tokenRect). */
export function tokenDocRect(doc, gridSize = 100) {
  const size = Number(gridSize) || 100;
  if (!doc) return null;
  return {
    x: Math.round((Number(doc.x) || 0) / size), y: Math.round((Number(doc.y) || 0) / size),
    w: Math.max(1, Math.round(Number(doc.width) || 1)), h: Math.max(1, Math.round(Number(doc.height) || 1))
  };
}

/**
 * Почему удержание оборвалось досрочно ("" — держится).
 * @param {object} holder  держащий
 * @param {{holderToken?:object, attackerToken?:object, gridSize?:number}} geo  документы токенов
 */
export function holdBreakReason(holder, { holderToken = null, attackerToken = null, gridSize = 100 } = {}) {
  if (!heldTempormortis(holder)) return "Темпормортис выпущен из руки";
  if (haywireFieldIntensity(holder) > 0) return "держащий в поле Haywire";
  if (holderToken && attackerToken) {
    const a = tokenDocRect(holderToken, gridSize), b = tokenDocRect(attackerToken, gridSize);
    if (a && b && contactType(a, b) === "none") return "базовый контакт разорван";
  }
  return "";
}

/**
 * Кто замедляет этого атакующего: первое живое удержание среди кандидатов.
 * @param {object} attacker
 * @param {Array<{actor:object, token?:object}>} candidates  акторы сцены с токенами
 * @param {{attackerToken?:object, gridSize?:number, combatId?:string|null}} geo  combatId — идущий бой: удержание чужого боя не действует
 * @returns {{holder:object, hold:object}|null}
 */
export function slowingHold(attacker, candidates, { attackerToken = null, gridSize = 100, combatId = null } = {}) {
  const uuid = attacker?.uuid;
  if (!uuid) return null;
  for (const { actor, token } of candidates ?? []) {
    if (!actor || actor === attacker) continue;
    const hold = (actor.flags?.[NS]?.[TEMPORMORTIS_HOLD_FLAG]?.holds ?? []).find(h => h.attackerUuid === uuid);
    if (!hold || (hold.combatId && combatId && hold.combatId !== combatId)) continue;
    if (holdBreakReason(actor, { holderToken: token, attackerToken, gridSize })) continue;
    return { holder: actor, hold };
  }
  return null;
}

/** Правило: замедленный атакующий — −10 на все Избегания. */
export function tempormortisRules(slowing) {
  if (!slowing) return [];
  const label = `Темпормортис (${slowing.holder?.name ?? "держащий"}): замедлен`;
  return [{ id: "tool.tempormortis.slowed", label, when: {},
    effects: [{ kind: "rollBonus", target: "evasion", value: TEMPORMORTIS_EVASION, auto: true, label }] }];
}

/** Причина отказа действию замедленного ("" — может действовать). */
export function tempormortisActionReason(slowing) {
  if (!slowing) return "";
  return `время замедлено Темпормортисом (${slowing.holder?.name ?? "держащий"}) — действия отложены до конца его следующего Хода`;
}
