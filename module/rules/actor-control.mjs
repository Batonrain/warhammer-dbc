// module/rules/actor-control.mjs
// ════════════════════════════════════════════════════════════════════════
//  Контроль чужого токена — общий примитив (wdbc-ux8a, по прямому запросу
//  пользователя 15.09.2026, на основе трёх находок книги: "Volunteer Actor"/
//  "Доброволец Актёр" — марионетка через мононить (первый подключённый
//  случай), "Maggot Parasite"/"Опарыш-Паразит" — полное переселение
//  сознания, "Exarch of the Eagle Pilots" — управление постами СВОЕГО
//  экипажа [этот случай сюда НЕ входит — не адверсариальный захват чужого].
//
//  Флаг живёт НА КОНТРОЛИРУЕМОМ акторе (flags.warhammer-dbc.controlledBy) —
//  тот же принцип единственного источника истины, что у tempGrant/Condition:
//  снять контроль значит снять один этот флаг.
//
//  Длительность — той же формой поля, что уже даёт rules/temp-grant.mjs
//  (unit: "worldTime"|"round", expiresAt/expiresAtRound/combatId) —
//  isControlExpired ПЕРЕИСПОЛЬЗУЕТ isTempGrantExpired напрямую для этих двух
//  unit'ов, не копирует логику. "battle" — третий unit, но не через
//  сравнение (round/worldTime сравнивают текущее значение с дедлайном) — до
//  конца боя снимается Hooks.on("deleteCombat") (releaseControlOnCombatEnd),
//  тот же приём, что уже даёт combat/wrapped-in-chaos.mjs::
//  clearTaintedBladeBuffs. "permanent" — не имеет unit вовсе, снимается
//  только явным releaseControl() (обрыв нити, смерть цели и т.п. — решает
//  вызывающая находка).
//
//  Чистый модуль: ни одного обращения к Foundry на верхнем уровне (актор и
//  combat приходят аргументами, как у temp-grant.mjs/cooldown.mjs).
// ════════════════════════════════════════════════════════════════════════

import { isTempGrantExpired } from "./temp-grant.mjs";

const SCOPE = "warhammer-dbc";
const FLAG = "controlledBy";

/** Кого контролирует актор: [{uuid, name, kind}] — пишет combat/actor-control-sync.mjs по флагам целей. */
export const CONTROLS_FLAG = "controls";
/** Что выдано контролёру на время контроля (права, сторона, Инициатива) — чтобы вернуть. */
export const CONTROL_GRANTS_FLAG = "controlGrants";
/** Эффект WS/BS контролёра на цели. */
export const CONTROL_EFFECT_FLAG = "controlSkills";

/**
 * Виды контроля: share — права на лист и токен; initiative — действует сразу после контролёра; skills — WS/BS
 * контролёра, если выше; lash — 1 полудействие, без Реакций; noMental — без Ментальных действий;
 * side — сторона токена; dies — гибель контролёра отпускает.
 */
export const CONTROL_KINDS = Object.freeze({
  lash: { label: "Плеть Подчинения", share: true, lash: true, noMental: true, dies: true },
  enthrall: { label: "Порабощение", share: true, initiative: true, skills: true, dies: true },
  compel: { label: "Принуждение", share: true },
  numerica: { label: "Нумерика Покорение", share: true, skills: true, noMental: true, cutNoosphere: true, dies: true },
  phantasm: { label: "Цифровой Фантазм (только чувства)", dies: true },
  sheev: { label: "Приказ Старца Шива", side: "caster" },
  initiation: { label: "Инициация Скрапкода", share: true },
  confession: { label: "Исповедь Скрапкода", share: true, side: "caster" },
  avatar: { label: "Аватар Металла", share: true, initiative: true, dies: true },
  parasite: { label: "Паразит", share: true },
  possession: { label: "Одержимость", share: true },
  mimic: { label: "Поцелуй Мимика", share: true },
  awakening: { label: "Пробуждение" },
  daemonPlate: { label: "Демонические Латы" },
  harbinger: { label: "Предвестник" },
  uprising: { label: "Восстание Металла", side: "hostile" }
});

/** Силы и Техночудеса, накладывающие контроль. hold — держится, пока держится сила; sustain — сила встаёт на поддержание. */
export const CONTROL_POWERS = Object.freeze({
  lash: { name: "Lash of Submission", title: "Плеть Подчинения", hold: "timed" },
  enthrall: { name: "Enthrall", title: "Порабощение", hold: "sustain", sustain: true },
  compel: { name: "Compel", title: "Принуждение" },
  harbinger: { name: "Harbinger", title: "Предвестник", hold: "sustain", sustain: true },
  uprising: { name: "Uprising of Metal", title: "Восстание Металла" },
  numerica: { name: "Numerica Subjugation", title: "Нумерика Покорение", hold: "process", won: "Действия цели — за техножрецом; она отключена от Ноосферы." },
  phantasm: { name: "Digital Phantasm", title: "Цифровой Фантазм", hold: "process", won: "Цифровые чувства цели видят иллюзии техножреца." },
  sheev: { name: "Order of Elder Sheev", title: "Приказ Старца Шива", infoguard: true, won: "Машина сменила сторону." },
  initiation: { name: "Scrapcode Initiation", title: "Инициация Скрапкода", hold: "process", infoguard: true, won: "Машина принимает вводы Хаоситов." },
  confession: { name: "Scrapcode Confession", title: "Исповедь Скрапкода", infoguard: true, won: "Машина считает своими техножреца и до I.b его союзников." }
});

export const controlSpec = kind => CONTROL_KINDS[kind] ?? {};

/** Держится ли источник этого вида контроля. */
export function sourceHolds(kind, item) {
  switch (CONTROL_POWERS[kind]?.hold) {
    case "timed": return !!item?.flags?.[SCOPE]?.psyTimed;
    case "sustain": return !!item?.system?.isSustained;
    case "process": return !!item?.system?.sustained;
    default: return true;
  }
}

/** Марионетки актора. */
export const controlledList = actor => (Array.isArray(actor?.flags?.[SCOPE]?.[CONTROLS_FLAG]) ? actor.flags[SCOPE][CONTROLS_FLAG] : []);

/** «Плеть Подчинения — Имя» для подсказки значка. */
export function controlLabel(control, name = "") {
  const label = CONTROL_KINDS[control?.kind]?.label ?? "";
  const who = control?.controllerName || name || "";
  return [label, who].filter(Boolean).join(" — ");
}

const total = (a, k) => Number(a?.system?.characteristics?.[k]?.total) || 0;

/** WS и BS контролёра, если они выше. */
export function skillChanges(target, controller) {
  return ["ws", "bs"].filter(k => total(controller, k) > total(target, k))
    .map(k => ({ key: `system.characteristics.${k}.totalFx`, type: "add", value: total(controller, k) - total(target, k), phase: "initial", priority: 0 }));
}

/** Плеть: одно полудействие и ни одной Реакции. */
export const isLashed = actor => !!controlSpec(controlOf(actor)?.kind).lash;
/** Под контролем без Ментальных действий. */
export const controlBlocksMental = actor => !!controlSpec(controlOf(actor)?.kind).noMental;

/** Предвестник: рейтинг автоматических Успехов, 0 — не под ним. */
export function harbingerPr(actor) {
  const c = controlOf(actor);
  return c?.kind === "harbinger" ? Math.max(1, Number(c.pr) || 0) : 0;
}

/** Исповедь Скрапкода: +½Cor.b (▲) к Инфограждению машины против всех, кроме её техножреца. */
export function confessionInfoguard(target, attackerUuid = "") {
  const c = controlOf(target);
  return c?.kind === "confession" && c.controllerUuid !== attackerUuid ? Math.ceil((Number(c.corb) || 0) / 2) : 0;
}

/** Сырой флаг контроля этого актора (controllerUuid/sourceItemUuid/permanent/unit/...) или null. */
export function controlOf(actor) {
  return actor?.getFlag?.(SCOPE, FLAG) ?? actor?.flags?.[SCOPE]?.[FLAG] ?? null;
}

/**
 * Истёк ли ЭТОТ флаг контроля прямо сейчас.
 * @param {?object} control  controlOf(actor)
 * @param {{worldTime?: number, combat?: ?{id: string, round: number}}} ctx
 */
export function isControlExpired(control, ctx = {}) {
  if (!control) return true;
  if (control.permanent) return false;
  // "battle" снимается ЦЕЛИКОМ хуком deleteCombat (releaseControlOnCombatEnd),
  // не сравнением здесь — если флаг ещё жив, для него бой не кончался.
  if (control.unit === "battle") return false;
  return isTempGrantExpired(control, ctx);
}

/** UUID контролирующего актора — null, если контроль истёк/отсутствует. */
export function controllerUuidOf(actor, ctx = {}) {
  const control = controlOf(actor);
  return isControlExpired(control, ctx) ? null : (control?.controllerUuid ?? null);
}

/**
 * Собрать флаг контроля. unit игнорируется при permanent:true.
 * @param {string} controllerUuid
 * @param {object} opts
 * @param {string} [opts.sourceItemUuid]  предмет/находка, давшая контроль (для releaseControlBySource)
 * @param {boolean} [opts.permanent]
 * @param {"worldTime"|"round"|"battle"|""} [opts.unit]
 * @param {number} [opts.durationValue]  секунды (worldTime) или Раунды (round)
 * @param {number} [opts.worldTime]      game.time.worldTime на момент установления
 * @param {?{id: string, round: number}} [opts.combat]
 */
export function buildControlFlag(controllerUuid, {
  sourceItemUuid = "", permanent = false, unit = "", durationValue = 0,
  worldTime = 0, combat = null, extra = null
} = {}) {
  const flag = { controllerUuid, sourceItemUuid, permanent: !!permanent, unit: permanent ? "" : unit };
  if (!permanent) {
    if (unit === "worldTime") {
      flag.expiresAt = Number(worldTime) + Number(durationValue);
    } else if (unit === "round") {
      flag.combatId = combat?.id ?? null;
      flag.expiresAtRound = (Number(combat?.round) || 0) + Number(durationValue);
    } else if (unit === "battle") {
      flag.combatId = combat?.id ?? null;
    }
  }
  // extra — вид и данные источника (kind, deg, threshold, …) или готовый срок roundGrant.
  if (extra) Object.assign(flag, extra);
  return flag;
}

/** Виды, которые переживают наложенный поверх временный контроль. */
const LASTING_KINDS = ["possession", "parasite", "mimic"];

/** Установить контроль над targetActor. Прежний постоянный (Одержимость, Паразит, Мимик) ждёт в prev и вернётся после снятия. */
export async function establishControl(targetActor, controllerUuid, opts = {}) {
  const flag = buildControlFlag(controllerUuid, opts), old = controlOf(targetActor);
  if (old && !LASTING_KINDS.includes(flag.kind)) {
    const { prev = null, ...own } = old;
    flag.prev = LASTING_KINDS.includes(own.kind) ? own : prev;
  } else if (old?.prev) flag.prev = null;
  await targetActor.setFlag(SCOPE, FLAG, flag);
  // Контроль разума над бойцом отряда: он сам и видевшие сослуживцы проходят
  // W ± Слаженность (глава «Командование»). Импорт ленивый — command-state
  // тянет источники правил.
  if (typeof game !== "undefined") {
    try { await (await import("../combat/command-state.mjs")).offerMindControlTests(targetActor); }
    catch (e) { console.warn("Warhammer DBC | контроль разума в отряде:", e); }
  }
}

/**
 * Снять контроль (независимо от причины — вызывающая находка решает, что это значит для цели). kind — снять
 * именно этот вид, даже если поверх него лежит временный: тот остаётся.
 */
export async function releaseControl(targetActor, { kind = "" } = {}) {
  const control = controlOf(targetActor), prev = control?.prev ?? null;
  if (kind && control?.kind && control.kind !== kind) {
    if (prev?.kind === kind) await targetActor.setFlag(SCOPE, `${FLAG}.prev`, null);
    return;
  }
  await targetActor.unsetFlag(SCOPE, FLAG);
  if (prev) await targetActor.setFlag(SCOPE, FLAG, prev);
}

/** Снять контроль со сроком "battle"/"round" ЭТОГО боя — и с тех, кто выбыл из трекера. Hooks.on("deleteCombat"). */
export async function releaseControlOnCombatEnd(combat) {
  const world = typeof game !== "undefined" && game.actors ? (await import("../migrations/unlinked-tokens.mjs")).worldAndTokenActors() : [];
  for (const a of new Set([...[...(combat?.combatants ?? [])].map(c => c.actor), ...world])) {
    const control = controlOf(a);
    if ((control?.unit === "battle" || control?.unit === "round") && control.combatId === combat.id) await releaseControl(a);
  }
}

/** Снять ИСТЁКШИЙ (round/worldTime) контроль на этом акторе. Hooks.on("updateWorldTime"/"updateCombat"). */
export async function sweepExpiredControl(actor, ctx) {
  const control = controlOf(actor);
  if (!control || control.permanent || control.unit === "battle") return;
  // Срок в Раундах — по своему бою: game.combat — бой просматриваемой сцены.
  const own = control.unit === "round" && control.combatId ? globalThis.game?.combats?.get?.(control.combatId) : null;
  if (isControlExpired(control, own ? { ...ctx, combat: own } : ctx)) await releaseControl(actor);
}
