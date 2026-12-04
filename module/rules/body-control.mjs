// module/rules/body-control.mjs
// ════════════════════════════════════════════════════════════════════════
//  Одержимый (core стр. 129-130): кто ведёт тело — хост или демон, и Таланты
//  «второй души».
//
//   Switch / Подменить: «Хост или демон могут раз в Ход за свободное действие
//     передать контроль над телом другому». Состояние — метка актора
//     bodyControl ("demon"; нет метки — тело ведёт хост).
//   Shared Defense / Общая Защита: «Одержимый получает дополнительную Реакцию,
//     но тратить её может только тот, кто не контролирует тело, используя свои
//     Характеристики и Навыки без эффектов Проявления и Даров». Здесь — профиль
//     Избегания неконтролирующей души: демон берётся со связанного листа
//     (rules/twin-spirit.mjs::twinDemonOf), хост — со своего листа. Ситуативные
//     поправки тела (стойка, Состояния, Усталость) остаются, поправки Даров и
//     подмены WS/BS демоном — снимаются (withoutPossessionMods).
//
//  Захват контроля демоном тестом W против W (Двойной Дух) системой не
//  ведётся — только добровольная передача Талантом Switch.
// ════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";

export const BODY_CONTROL_FLAG = "bodyControl";
/** Троттл Подменить: раз в Ход. */
export const SWITCH_FLAG = "possessedSwitch";
/** Троттл Общей Защиты: доп. Реакция — раз в Раунд. */
export const SHARED_DEFENSE_FLAG = "possessedSharedDefense";

const hasTalent = (actor, name) => [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, name));
export const hasSwitch = actor => hasTalent(actor, "Switch") || hasTalent(actor, "Подменить");
export const hasSharedDefense = actor => hasTalent(actor, "Shared Defense") || hasTalent(actor, "Общая Защита");

/** Кто ведёт тело: "demon" | "host". */
export const bodyController = actor =>
  actor?.flags?.["warhammer-dbc"]?.[BODY_CONTROL_FLAG] === "demon" ? "demon" : "host";

export const otherSoul = who => (who === "demon" ? "host" : "demon");
export const SOUL_LABEL = Object.freeze({ host: "хост", demon: "демон" });

const DEFENCE = Object.freeze({
  dodge: { char: "ag", skill: "dodge", stat: "Ag", word: "Уклонение" },
  parry: { char: "ws", skill: "parry", stat: "WS", word: "Парирование" }
});

/**
 * Профиль Избегания неконтролирующей души — объект-замена A/WS + Навыка для
 * combat/defense.mjs (тот же вход, что у Логис Ясновидения).
 * @param {object} host Одержимый
 * @param {"dodge"|"parry"} kind
 * @param {object|null} demon лист демона (twinDemonOf)
 * @returns {null|{total:number, rank:number, stat:string, label:string, soul:string, secondSoul:true}}
 *   null — демона-души нет на листе (тело ведёт хост, а лист демона не создан)
 */
export function secondSoulDefence(host, kind, demon) {
  const d = DEFENCE[kind];
  if (!d) return null;
  const soul = otherSoul(bodyController(host));
  const sheet = soul === "demon" ? demon : host;
  if (!sheet) return null;
  const base = Number(sheet.system?.characteristics?.[d.char]?.total) || 0;
  const rank = SKILL_RANKS[sheet.system?.skills?.[d.skill]?.rank ?? "untrained"]?.bonus ?? -20;
  const name = soul === "demon" ? (sheet.name || "демон") : "хост";
  return {
    total: base + rank, rank, stat: d.stat, soul, secondSoul: true,
    label: `Общая Защита — ${name}: ${d.stat} ${base}, ${d.word} ${rank >= 0 ? "+" : ""}${rank}`
  };
}

/** Поправки Даров («… / Дар: X») и подмены WS/BS демоном — не для неконтролирующей души. */
const isPossessionMod = m => {
  const id = String(m?.ruleId ?? "");
  return id.startsWith("possession.") || id.includes("Дар:");
};

/** collectTestMods без поправок Проявления и Даров (Общая Защита). */
export function withoutPossessionMods(ruleMods) {
  const list = (ruleMods?.list ?? []).filter(m => !isPossessionMod(m));
  const sgn = v => (v >= 0 ? `+${v}` : `${v}`);
  return {
    list,
    total: list.reduce((s, m) => s + (Number(m.value) || 0), 0),
    parts: list.map(m => `${m.label} ${sgn(Number(m.value) || 0)}`)
  };
}
