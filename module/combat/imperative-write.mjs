// module/combat/imperative-write.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Запись Императива на чужого актора (возврат QA пачки Ж, 127-7-core).
//
//  Носитель Императива живёт на ЦЕЛИ (rules/imperative.mjs). Игрок-техножрец
//  почти никогда не владеет союзником — наложение и продление Катафатическим
//  Гимном падали на правах Foundry (Гимн списывал Когницию, а союзнику ничего
//  не продлевал). Обе записи идут через gm-relay (writeToTarget): своя цель/ГМ —
//  сразу, чужая — активному ГМу сокетом. По сокету идут только ссылка на чудо
//  (и выбранный бонус Избеганий); бонусы, эффекты и сроки ГМ собирает сам по
//  чуду, которое обязано лежать у инициатора.
//    • imperativeApply  { sourceUuid, evasionBonus? } — наложить (замещает прежний);
//    • imperativeExtend { sourceUuid, extensions }    — Гимн: срок +1 Раунд носителю
//      этого чуда от этого инициатора, только если срок кончается в текущем Раунде.
// ════════════════════════════════════════════════════════════════════════════

import { applyImperative, IMPERATIVE_EXT_FLAG } from "../rules/imperative.mjs";
import { findTechImperative } from "../constants/tech-imperatives.mjs";
import { imperativeTargetChanges } from "../rules/imperative-effects.mjs";
import { itemHasName } from "../rules/predicates.mjs";

const NS = "warhammer-dbc";
export const IMPERATIVE_EVASION_MAX = 100;
export const IMPERATIVE_EXT_MAX = 20;

/** Бонусы носителя по конфигурации Императива (TECH_IMPERATIVES); evasionBonus — выбранный в диалоге. */
export function imperativeBonuses(config, evasionBonus = null) {
  if (!config) return {};
  if (config.evasionBonus == null) {
    return { label: config.label, ...(config.testMods ? { testMods: config.testMods } : {}),
      ...(config.rules ? { rules: config.rules } : {}),
      ...(config.attackedMods ? { attackedMods: config.attackedMods } : {}) };
  }
  return {
    evasionBonus: evasionBonus ?? config.evasionBonus,
    // wdbc-hdxj: знак «кроме Отскока в укрытие» фиксирован книгой и не следует
    // за отредактированным бонусом (imperative-bonuses.mjs::evasionImperativeBonus).
    evasionRecoilBonus: config.evasionRecoilBonus,
    coverApDelta: config.coverApDelta,
    coverApFloorRatio: config.coverApFloorRatio,
    coverApCeilRatio: config.coverApCeilRatio
  };
}

/** Форма операции (сторона ГМа, до чтения документов). */
export function checkImperativeOp(op) {
  if (op.kind === "imperativeApply") {
    if (Object.keys(op).some(k => !["kind", "sourceUuid", "evasionBonus"].includes(k))) return { ok: false, reason: "imperativeApply: лишние поля" };
    if (typeof op.sourceUuid !== "string" || !op.sourceUuid) return { ok: false, reason: "imperativeApply: нет чуда" };
    if (op.evasionBonus != null && !(Number.isInteger(op.evasionBonus) && Math.abs(op.evasionBonus) <= IMPERATIVE_EVASION_MAX))
      return { ok: false, reason: "imperativeApply: бонус Избеганий" };
    return { ok: true };
  }
  if (op.kind === "imperativeExtend") {
    if (Object.keys(op).some(k => !["kind", "sourceUuid", "extensions"].includes(k))) return { ok: false, reason: "imperativeExtend: лишние поля" };
    if (typeof op.sourceUuid !== "string" || !op.sourceUuid) return { ok: false, reason: "imperativeExtend: нет чуда" };
    if (!Number.isInteger(op.extensions) || op.extensions < 1 || op.extensions > IMPERATIVE_EXT_MAX) return { ok: false, reason: "imperativeExtend: продления" };
    return { ok: true };
  }
  return { ok: false, reason: `неизвестный вид: ${op.kind}` };
}

/**
 * Бой, к которому относится запись: где комбатант — цель или инициатор. У ГМа
 * game.combat — бой, открытый в трекере, и он может быть чужим (ревью).
 */
export function combatOf(actors, combats = globalThis.game?.combats, fallback = globalThis.game?.combat) {
  const uuids = new Set((actors ?? []).map(a => a?.uuid).filter(Boolean));
  const list = [...(combats ?? [])];
  const hit = list.find(c => c?.started !== false && [...(c?.combatants ?? [])].some(cb => uuids.has(cb?.actor?.uuid)));
  return hit ?? fallback ?? null;
}

/** Носитель Императива цели (ровно один на цель) — по флагу, без getFlag. */
function carrierOf(actor) {
  return [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.imperativeCarrier === true) ?? null;
}

/** Наложить Императив чуда item от caster на цель (пишущий клиент уже имеет право). */
async function applyImperativeFrom(target, item, caster, evasionBonus = null) {
  const combat = combatOf([target, caster]);
  const config = findTechImperative(item);
  if (!config) return null;
  const evasion = config.evasionBonus == null ? null : (evasionBonus ?? config.evasionBonus);
  const changes = config.evasionBonus == null ? imperativeTargetChanges(target, config) : [];
  return applyImperative(target, { sourceItem: item, casterActor: caster, label: config.label,
    bonuses: imperativeBonuses(config, evasion), changes, combat });
}

/** Исполнить запись (ГМ или владелец цели). Чудо обязано лежать у инициатора. */
export async function performImperativeWrite(target, op, initiator) {
  if (!target || !initiator) return false;
  if (op.kind === "imperativeApply") {
    const item = await fromUuid(op.sourceUuid).catch(() => null);
    if (!item || (item.parent?.uuid ?? item.actor?.uuid) !== initiator.uuid) return false;
    return applyImperativeFrom(target, item, initiator, op.evasionBonus);
  }
  if (op.kind === "imperativeExtend") {
    const carrier = carrierOf(target);
    const f = carrier?.flags?.[NS] ?? {};
    if (!carrier || f.imperativeCasterId !== initiator.id || f.imperativeSourceUuid !== op.sourceUuid) return false;
    // Продлевает только тот, у кого есть сам Гимн (ГМ сверяет, сокет открыт любому).
    if (![...(initiator.items ?? [])].some(i => itemHasName(i, "Kataphatic Hymn"))) return false;
    // Продлевается только Императив прошлого Хода — тот, чей срок кончается сейчас.
    const round = Number(combatOf([target, initiator])?.round) || 0;
    if (Number(f.imperativeExpireRound) !== round) return false;
    await carrier.update({
      [`flags.${NS}.imperativeExpireRound`]: round + 1,
      [`flags.${NS}.${IMPERATIVE_EXT_FLAG}`]: Math.max(op.extensions, (Number(f[IMPERATIVE_EXT_FLAG]) || 0) + 1)
    });
    return true;
  }
  return false;
}

/** Может ли этот клиент записать на цели (сам или через ГМа). */
export function canWriteImperative(targets) {
  const user = globalThis.game?.user;
  if (user?.isGM) return true;
  return (targets ?? []).every(t => t?.isOwner !== false) || !!globalThis.game?.users?.activeGM;
}

/** Наложить Императив цели: своя/ГМ — сразу, чужая — через ГМа. false — записать некому. */
export async function imposeImperative(target, { item, caster, evasionBonus = null }) {
  // Своя цель или ГМ — сразу, с документом чуда в руках (без поиска по uuid).
  if (globalThis.game?.user?.isGM || target?.isOwner !== false) {
    await applyImperativeFrom(target, item, caster, evasionBonus == null ? null : Math.trunc(Number(evasionBonus) || 0));
    return true;
  }
  const { writeToTarget } = await import("./gm-relay.mjs");
  const op = { kind: "imperativeApply", sourceUuid: item.uuid,
    ...(evasionBonus != null ? { evasionBonus: Math.trunc(Number(evasionBonus) || 0) } : {}) };
  return writeToTarget(target, op, caster);
}

/** Продлить Императив цели Гимном: своя/ГМ — сразу, чужая — через ГМа. */
export async function extendImperative(target, { sourceUuid, caster, extensions }) {
  const { writeToTarget } = await import("./gm-relay.mjs");
  return writeToTarget(target, { kind: "imperativeExtend", sourceUuid, extensions }, caster);
}
