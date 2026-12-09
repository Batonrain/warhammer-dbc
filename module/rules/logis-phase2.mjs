// module/rules/logis-phase2.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чудеса Логис (core стр. 386–388), чистая часть: что Логис-Данные (ЛД) меняют
//  в чужих и своих тестах. Накопление и траты ЛД — rules/logis-data.mjs, окна,
//  кнопки и сгорание меток — combat/logis-phase2.mjs.
//
//  Метки на техножреце (flags.warhammer-dbc):
//    logisRoutine   {targetUuid, bonus}  Рутина: +10×ЛД на следующий тест по
//                                        объекту (bonus 0 — попытка провалена);
//    logisLogarithm {targetUuid, spend}  Логарифм: следующий тест по цели —
//                                        автоуспех с 3×spend Успехами, цели −5×spend;
//    logisProphecy  {targetUuid, name}   Пророчество: фокус, пока держится Процесс;
//    logisReaction  {targetUuid, value}  Пророчество: Реакция только против цели.
//  Объект теста: соперник встречного (ctx.logisOpponent) → цель броска
//  (ctx.targetActor) → Foundry-таргет → сам жрец.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { LOGIS_FLAG, logisCap, logisCount, logisKey, hasLogisInput } from "./logis-data.mjs";

const NS = "warhammer-dbc";
export const LOGIS_ROUTINE_FLAG = "logisRoutine";
export const LOGIS_LOGARITHM_FLAG = "logisLogarithm";
export const LOGIS_PROPHECY_FLAG = "logisProphecy";
export const LOGIS_REACTION_FLAG = "logisReaction";
/** Пометка карточки: тест самого чуда Логис — меток не жжёт. */
export const LOGIS_CARD_SKIP = "logisSkip";
/** Пометка карточки: Логарифм в этот тест не подставлялся (активация Техночуда) — его метку не жечь. */
export const LOGIS_KEEP_LOGARITHM = "logisKeepLogarithm";
export const LOGIS_ROUTINE_RULE = "logis.routine";
/** Характеристики физических действий («против физических действий цели»). */
const PHYSICAL_CHARS = new Set(["ws", "bs", "s", "t", "ag"]);
export const isPhysicalChar = key => PHYSICAL_CHARS.has(String(key ?? "").toLowerCase());

const flagOf = (actor, key) => actor?.getFlag?.(NS, key) ?? actor?.flags?.[NS]?.[key] ?? null;

/** ЛД жреца на объект; сам жрец и статичный объект — максимум («считаются имеющими максимум ЛД»). */
export function logisCountFor(priest, uuid) {
  if (!hasLogisInput(priest)) return 0;
  const map = flagOf(priest, LOGIS_FLAG) ?? {};
  if (uuid && uuid === priest?.uuid && !map[logisKey(uuid)]) return logisCap(priest);
  return Math.min(logisCap(priest), logisCount(map, uuid));
}

/** Объект, связанный с тестом жреца. */
export function logisTestTarget(actor, ctx = {}) {
  const t = ctx.logisOpponent ?? ctx.targetActor
    ?? [...(globalThis.game?.user?.targets ?? [])][0]?.actor ?? actor;
  return t?.uuid ?? "";
}

const prophecyHeld = actor => [...(actor?.items ?? [])].some(i => i?.type === "techPower" && !!i.system?.sustained
  && (itemHasName(i, "Logis Prophecy") || itemHasName(i, "Логис Пророчество")));

/** Действующий фокус Пророчества: {targetUuid, name, n} или null. */
export function logisProphecyOf(priest) {
  const f = flagOf(priest, LOGIS_PROPHECY_FLAG);
  if (!f?.targetUuid || !prophecyHeld(priest)) return null;
  return { targetUuid: f.targetUuid, name: f.name ?? "", n: logisCountFor(priest, f.targetUuid) };
}

/** Бонус Рутины жреца по объекту (0 — метки нет или попытка провалена). */
export function logisRoutineBonus(actor, uuid) {
  const f = flagOf(actor, LOGIS_ROUTINE_FLAG);
  return f?.targetUuid && f.targetUuid === uuid ? Math.max(0, Number(f.bonus) || 0) : 0;
}

/** Сколько ЛД вложено Логарифмом в следующий тест по объекту. */
export function logisLogarithmSpend(actor, uuid) {
  const f = flagOf(actor, LOGIS_LOGARITHM_FLAG);
  return f?.targetUuid && f.targetUuid === uuid ? Math.max(0, Number(f.spend) || 0) : 0;
}

/**
 * Поправки ОТВЕЧАЮЩЕЙ стороны (Избегание, встречный) против действия initiator:
 * Пророчество ответчика (+5×ЛД, только физические действия), Пророчество
 * инициатора по ответчику (−5×ЛД), Рутина ответчика, Логарифм инициатора (penalty).
 * routine — готовый бонус Рутины (переброс: метка уже сгорела), null — читать метку.
 */
export function logisDefenceMods(defender, initiator, { physical = true, routine = null, penalty = 0 } = {}) {
  if (!defender?.uuid || !initiator?.uuid) return [];
  const out = [];
  const own = logisProphecyOf(defender);
  if (own?.n && physical && own.targetUuid === initiator.uuid) out.push({ value: 5 * own.n, label: `Логис Пророчество (${own.n} ЛД)` });
  const theirs = logisProphecyOf(initiator);
  if (theirs?.n && theirs.targetUuid === defender.uuid) out.push({ value: -5 * theirs.n, label: `Логис Пророчество: ${initiator.name ?? "техножрец"}` });
  const r = routine == null ? logisRoutineBonus(defender, initiator.uuid) : Number(routine) || 0;
  if (r) out.push({ value: r, label: "Логис Рутина" });
  if (Number(penalty)) out.push({ value: Number(penalty), label: `Логарифм Определённости: ${initiator.name ?? "техножрец"}` });
  return out;
}

/** Штраф цели от Логарифма. */
export const logisPenalty = spend => -5 * Math.max(0, Number(spend) || 0) || 0;

/** Источник правил «logis» (rules/sources.mjs). */
export function logisRules(actor, ctx = {}) {
  const out = [];
  const mod = (id, label, value, extra = {}) => out.push({ id, label, when: {},
    effects: [{ kind: "rollBonus", target: "all", value, auto: true, label, ...extra }] });

  // Ответ на чужое действие: соперник известен документом.
  if (ctx.logisOpponent) {
    const mods = logisDefenceMods(actor, ctx.logisOpponent, { physical: ctx.logisPhysical !== false, penalty: ctx.logisPenalty });
    mods.forEach((m, i) => mod(m.label === "Логис Рутина" ? LOGIS_ROUTINE_RULE : `logis.response.${i}`, m.label, m.value));
  } else if (!ctx.logisActivation && flagOf(actor, LOGIS_ROUTINE_FLAG)) {
    // Кнопка защиты считает Рутину по атакующему сама (logisDefenceMods): здесь он неизвестен.
    const button = ctx.kind === "skill" && (ctx.skill === "dodge" || ctx.skill === "parry") && !("targetActor" in ctx);
    const bonus = button ? 0 : logisRoutineBonus(actor, logisTestTarget(actor, ctx));
    if (bonus) mod(LOGIS_ROUTINE_RULE, "Логис Рутина", bonus);
  }

  // Логис Ввод: «Logic(I) вместо Awareness(P)» — разница Порогов, если она в пользу жреца.
  if (ctx.skill === "awareness" && String(ctx.char ?? "").toLowerCase() !== "int" && hasLogisInput(actor)) {
    const diff = (Number(actor?.system?.skills?.logic?.total) || 0) - (Number(actor?.system?.skills?.awareness?.total) || 0);
    if (diff > 0) mod("logis.input", "Логис Ввод: Logic(I) вместо Awareness", diff, { target: "skill:awareness", auto: false, preChecked: true });
  }
  return out;
}

/** Сработали ли метки на тест по объекту: какие флаги снять. */
export function logisSpentFlags(actor, uuid, { defence = false } = {}) {
  // Логарифм — про своё действие против цели: Избегание её атаки его не тратит.
  return [LOGIS_ROUTINE_FLAG, ...(defence ? [] : [LOGIS_LOGARITHM_FLAG])].filter(k => {
    const f = flagOf(actor, k);
    return !!f?.targetUuid && f.targetUuid === uuid;
  });
}

/** Объект теста по флагам карточки (flags.warhammer-dbc сообщения); "" — на карточке его нет. */
export function logisCardTarget(flags = {}) {
  return flags.logisTarget || flags.defenceTest?.opts?.attackerUuid || flags.attack?.targetUuid || flags.skillTest?.targetUuid || "";
}

/** Реакция Пророчества против действий against. */
export function logisReactionPool(actor, against) {
  const f = flagOf(actor, LOGIS_REACTION_FLAG);
  const p = logisProphecyOf(actor);
  return p && against?.uuid && f?.targetUuid === against.uuid && p.targetUuid === against.uuid ? Math.max(0, Number(f.value) || 0) : 0;
}
