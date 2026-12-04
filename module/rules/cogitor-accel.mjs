// module/rules/cogitor-accel.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ускорение мысли Когитора (Стадия Пакта 1 Когитора; 595-r8): «Раз в Ход может
//  потратить Очко Вдохновения… дополнительное полудействие только на
//  не-физические ментальные действия. От активации ускорения до конца своего
//  Хода получает −20 на все ментальные действия и −10 на все остальные
//  (меньше на дальнейших Стадиях). Штраф применяется только на действия — не на
//  Реакции, встречные тесты и тесты против свойств оружия.»
//
//  Метка COGITOR_ACCEL_FLAG = {combatId, round, turn, mental, other} ставит
//  кнопка Стадии 1 (скрипт пака); действует, пока идёт тот же Ход того же боя.
//  Ментальные — психосилы и тесты на I/P/W/F/Inf; остальное — «прочие».
//  Не трогает: Уклонение/Парирование (Реакции), Состязание (ctx.contest),
//  Инициативу. Тесты против свойств оружия — за столом (у них нет признака).
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { onceLimitKey } from "./once-limit.mjs";
import { skillTestValue } from "./astartes-elite-common.mjs";
import { hasRuleFlag } from "./flags.mjs";

export const COGITOR_ACCEL_FLAG = "cogitorAccel";
/** Штраф по Стадии Пакта Когитора: [ментальные, прочие]. */
const PENALTY = [[-20, -10], [-15, -10], [-10, -5], [-5, -5], [0, 0]];
const MENTAL_CHARS = new Set(["int", "per", "wp", "fel", "inf"]);
const REACTION_SKILLS = new Set(["dodge", "parry"]);

export function cogitorAccelPenalty(stage) {
  const [mental, other] = PENALTY[Math.max(0, Math.min(4, (Number(stage) || 1) - 1))];
  return { mental, other };
}

/** Метка при активации; вне боя — null (Хода нет, штрафу не к чему привязаться). */
export function cogitorAccelMark(stage, combat) {
  if (!combat?.started || !combat.id) return null;
  return { combatId: combat.id, round: Number(combat.round) || 0, turn: Number(combat.turn) || 0, ...cogitorAccelPenalty(stage) };
}

export function cogitorAccelActive(flag, combat) {
  return !!(flag && combat?.started && flag.combatId === combat.id
    && flag.round === (Number(combat.round) || 0) && flag.turn === (Number(combat.turn) || 0));
}

/** Правила реестра: штраф на действия текущего Хода. */
export function cogitorAccelRules(actor, ctx = {}, combat = globalThis.game?.combat) {
  const flag = actor?.flags?.["warhammer-dbc"]?.[COGITOR_ACCEL_FLAG] ?? actor?.getFlag?.("warhammer-dbc", COGITOR_ACCEL_FLAG);
  if (!cogitorAccelActive(flag, combat)) return [];
  if (ctx.kind === "initiative" || ctx.contest) return [];
  if (REACTION_SKILLS.has(String(ctx.skill ?? "").toLowerCase())) return [];
  const mental = ctx.kind === "power" || (ctx.kind !== "attack" && MENTAL_CHARS.has(String(ctx.char ?? "").toLowerCase()));
  const value = mental ? flag.mental : flag.other;
  if (!value) return [];
  return [{
    id: "cogitor.accel", label: "Ускорение мысли Когитора", when: {},
    effects: [{ kind: "rollBonus", target: "all", value, auto: true,
      label: `Ускорение мысли: ${mental ? "ментальное" : "прочее"} действие ${value}` }]
  }];
}

// ── Стадии Пакта Когитора (core стр. 159; большой список, 3б) ───────────────
/** Высшая взятая Стадия Пакта Когитора (0 — нет). */
export function cogitorStage(actor) {
  const names = [...(actor?.items ?? [])].filter(i => i?.type === "talent");
  for (let n = 5; n >= 1; n--) if (names.some(i => itemHasName(i, `Cogitor Pact Stage ${n}`))) return n;
  return 0;
}
/** Восстановление Вдохновения по Стадиям 0…5. */
const RESTORE = [1, 1, 1, 2, 2, 3];
export const cogitorRestore = stage => RESTORE[Math.max(0, Math.min(5, Number(stage) || 0))];

/** Стадия 1: иммунитет к Haywire, если у попадания нет Sanctified. */
export const cogitorHaywireImmune = (actor, { sanctified = false } = {}) => !sanctified && cogitorStage(actor) >= 1;

/** Стадия 1: аура Парии — поле Haywire 6, Оглушает, пока он в поле. */
export const cogitorStunnedByVoid = actor => cogitorStage(actor) >= 1 && hasRuleFlag(actor, "pariah.void");

/** Стадия 2: «удваивает свой вес ношения, подъёма и толкания». */
export const cogitorCarryMultiplier = actor => cogitorStage(actor) >= 2 ? 2 : 1;

/** Стадия 3: пламя из раны от непоглощённого R/I/X. */
export const cogitorFlameTriggers = (actor, { netDamage = 0, damageType = "" } = {}) =>
  netDamage > 0 && ["rending", "impact", "blast"].includes(damageType) && cogitorStage(actor) >= 3;

const SOCIAL = ["charm", "command", "deceive", "intimidate", "inquiry", "interrogation", "commerce"];
/** Стадия 3: переброс I/P/W раз в Раунд и Logic вместо социального теста (источник «cogitorPact»). */
export function cogitorPactRules(actor, ctx = {}) {
  if (cogitorStage(actor) < 3) return [];
  const out = [];
  const char = String(ctx.char ?? ctx.charKey ?? "").toLowerCase();
  if (["int", "per", "wp"].includes(char) && ctx.kind !== "attack") {
    out.push({ id: "cogitor.reroll", label: "Стадия Пакта 3 (Когитор)", when: {},
      effects: [{ kind: "rollMode", target: "all", mode: "keepBest", rolls: 2, limit: onceLimitKey("round", "cogitor-pact3"),
        label: "Когитор: переброс теста I, P или W (раз в Раунд)" }] });
  }
  const skill = String(ctx.skill ?? "").toLowerCase();
  if (SOCIAL.includes(skill)) {
    const diff = skillTestValue(actor, { skill: "logic" }).value - skillTestValue(actor, { skill }).value;
    if (diff > 0) out.push({ id: "cogitor.logicSocial", label: "Стадия Пакта 3 (Когитор)", when: {},
      effects: [{ kind: "rollBonus", target: `skill:${skill}`, value: diff, auto: true, label: `Когитор: Logic вместо социального теста (+${diff})` }] });
  }
  return out;
}

/** Стадия 5: при ускорении — до 2 атак в Ход. */
export const cogitorAccelAttackBonus = (actor, combat = globalThis.game?.combat) =>
  cogitorStage(actor) >= 5 && cogitorAccelActive(actor?.flags?.["warhammer-dbc"]?.[COGITOR_ACCEL_FLAG], combat) ? 1 : 0;

/** Стадия 5: свойство оружия Daemonic Armament на выбор. */
export const COGITOR_ARMAMENT_PROPS = Object.freeze([
  { key: "force", label: "Force" }, { key: "haywire", rating: 0, label: "Haywire (0)" }, { key: "tainted", label: "Tainted" }
]);

/** Стадия 5: неистраченное полудействие ускорения → Реакция (конец Хода). */
export const cogitorTurnsHalfIntoReaction = (actor, flag, { combatId = "", round = 0, ap = 0 } = {}) =>
  cogitorStage(actor) >= 5 && !!flag && flag.combatId === combatId && Math.abs((Number(round) || 0) - flag.round) <= 1 && Number(ap) >= 1;
