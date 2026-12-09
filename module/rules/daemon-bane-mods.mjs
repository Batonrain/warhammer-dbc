// module/rules/daemon-bane-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Моды оружия против демонов (справка Аудита «Моды оружия» И-7/И-8, core стр. 225):
//
//  Эфирный Накопитель — «Когда персонаж наносит попадание этим оружием (после
//    Избеганий и щитов) он может выбрать разрядить накопитель — оружие наносит
//    1d10+5 непоглощаемого E Dmg, увеличивающийся до 2d10+5 против псайкеров и
//    демонов, и на 1 минуту (12 Раундов) после этого оружие игнорирует Трейты
//    Daemonic и Stuff of Nightmares, в т.ч. для попадания, при котором его
//    активировали. После активации накопитель должен перезарядиться 1 час …
//    Не-Хаоситы при разрядке накопителя получают 1d5 Порчи».
//  Пентаграмматические Печати — «Оружие игнорирует Трейты Daemonic и Stuff of
//    Nightmares на последователях Бога, символика которого вписана в печати, а
//    если в них вписано Истинное Имя, эффект такой же на демоне и всех его
//    демонических подчинённых, а также даёт оружию свойство Sanctified,
//    Преимущество на атаки, и +1 кубик урона только против этого демона».
//
//  Чистые функции: моды — предметы с system, цель — актор-литерал. Читают
//  rules/daemonic-bypass.mjs (T.b Daemonic), combat/damage.mjs (Критические
//  Эффекты Stuff of Nightmares), combat/attack.mjs и окно атаки (Печати по Имени).
// ════════════════════════════════════════════════════════════════════════════

import { actorPatronKey } from "./talent-targets.mjs";

/** Разряд Накопителя: обычная цель / псайкер или демон. */
export const AETHERIC_DAMAGE = "1d10+5";
export const AETHERIC_DAMAGE_VS_WARP = "2d10+5";
/** «на 1 минуту (12 Раундов)» — Раунды боя; вне боя — 60 секунд мирового времени. */
export const AETHERIC_BANE_ROUNDS = 12;
export const AETHERIC_BANE_SECONDS = 60;
/** «перезарядиться 1 час». */
export const AETHERIC_RECHARGE_SECONDS = 3600;
/** «Не-Хаоситы при разрядке накопителя получают 1d5 Порчи». */
export const AETHERIC_CORRUPTION = "1d5";

const fx = m => m?.system?.effects ?? {};

/** Демон: актор-демон или носитель Черты Daemonic. */
function isDaemon(actor, hasDaemonic) {
  return actor?.type === "daemon" || actor?.type === "demonPrince" || !!hasDaemonic?.(actor);
}

/** Формула разряда: 2d10+5 по псайкеру и демону, иначе 1d10+5. */
export function aethericDamageFormula(target, { hasDaemonic = null } = {}) {
  return (target?.system?.isPsyker || isDaemon(target, hasDaemonic)) ? AETHERIC_DAMAGE_VS_WARP : AETHERIC_DAMAGE;
}

/** Хаосит ли разряжающий (Порча 1d5 — только не-Хаоситам): Покровитель Хаоса или принадлежность еретика. */
export function isChaosAligned(actor) {
  const sys = actor?.system ?? {};
  return !!actorPatronKey(actor) || sys.alignment === "heretic";
}

/** Накопитель заряжен (заряд есть). */
export const aethericReady = mod => !!fx(mod).aethericAccumulator && (Number(mod?.system?.charges?.value) || 0) > 0;

/**
 * Запись разряда: заряд 0, «игнорирует Daemonic» до конца 12-го Раунда (или 60 с вне боя),
 * перезарядка — через час мирового времени.
 * @param {{combatId?:string, round?:number, worldTime?:number}} now
 */
export function aethericDischargeUpdate({ combatId = "", round = 0, worldTime = 0 } = {}) {
  const t = Number(worldTime) || 0;
  return {
    "system.charges.value": 0,
    "system.bane.combatId": combatId || "",
    "system.bane.untilRound": combatId ? (Number(round) || 0) + AETHERIC_BANE_ROUNDS : 0,
    "system.bane.untilTime": combatId ? 0 : t + AETHERIC_BANE_SECONDS,
    "system.rechargeAt": t + AETHERIC_RECHARGE_SECONDS
  };
}

/** Сколько секунд мирового времени осталось до перезарядки (0 — уже можно). */
export function aethericRechargeLeft(mod, worldTime = 0) {
  if (!fx(mod).aethericAccumulator) return 0;
  return Math.max(0, (Number(mod?.system?.rechargeAt) || 0) - (Number(worldTime) || 0));
}

/**
 * Действует ли ещё разряд («12 Раундов»). В бою — по Раунду того же боя; вне боя — по времени мира.
 * @param {{combatId?:string, round?:number, worldTime?:number}} now
 */
export function aethericBaneActive(mod, { combatId = "", round = 0, worldTime = 0 } = {}) {
  const b = mod?.system?.bane ?? {};
  if (!fx(mod).aethericAccumulator) return false;
  // Раунд разряда — первый из 12: действует в Раундах [R, R+12) (ревью 01.12: «<=» давало 13).
  if (b.combatId) return !!combatId && b.combatId === combatId && (Number(round) || 0) < (Number(b.untilRound) || 0);
  return (Number(b.untilTime) || 0) > 0 && (Number(worldTime) || 0) <= Number(b.untilTime);
}

/** id «базового» актора цели: у несвязанного токена — актор из мира, от которого он сделан. */
const baseActorId = a => a?.token?.baseActor?.id ?? a?.prototypeToken?.actorId ?? a?.id ?? "";

/** Печати вписаны (ВКЛ мода; не включаемый мод — по данным). */
const sealOn = mod => !!fx(mod).pentagrammicSeals && !(mod?.system?.activatable && !mod?.system?.active);

/** Печати с Истинным Именем этой цели (сам демон; подчинённые — за столом). */
export function sealNamesTarget(mod, target) {
  const s = mod?.system?.seal ?? {};
  if (!sealOn(mod) || !target) return false;
  if (s.actorId && s.actorId === baseActorId(target)) return true;
  const name = String(s.name ?? "").trim().toLowerCase();
  return !!name && String(target?.name ?? "").trim().toLowerCase() === name;
}

/** Печати действуют на цель: последователь вписанного Бога или демон Истинного Имени. */
export function sealAppliesTo(mod, target) {
  if (!sealOn(mod) || !target) return false;
  const god = String(mod?.system?.seal?.god ?? "");
  if (god && actorPatronKey(target) === god) return true;
  return sealNamesTarget(mod, target);
}

/**
 * Игнорирует ли оружие с этими модами Daemonic и Stuff of Nightmares этой цели:
 * разряд Накопителя ещё действует или Печати вписаны на неё.
 */
export function modsBaneTarget(mods, target, now = {}) {
  return (mods ?? []).some(m => !m?.system?.spent && (aethericBaneActive(m, now) || sealAppliesTo(m, target)));
}

/** Печати с Истинным Именем против этой цели: Sanctified, Преимущество на атаки, +1 кубик урона. */
export function sealNameBonus(mods, target) {
  return (mods ?? []).some(m => sealNamesTarget(m, target));
}
