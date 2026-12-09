// module/rules/daemonic-bypass.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Обход Трейта Daemonic (X) (Sahara daemonic-force-sanctified-warp-weapon, п.3).
//
//  Книга (core.json, Трейт Daemonic (X)): «Психосилы, оружие со свойствами
//  Force, Sanctified или Warp Weapon, естественное оружие персонажей с этим
//  Трейтом, Демонические и Руническое оружие игнорируют дополнительный T.b и
//  иммунитеты от этого Трейта».
//
//  Здесь — часть про T.b: сколько Бонуса Стойкости даёт сам Трейт (X лежит в
//  ActiveEffect Черты, ключ system.characteristics.t.bonusFx) и игнорирует ли
//  его это попадание. Читает combat/damage.mjs::applyDamageToActor. Варп-Оружие
//  обходит T.b целиком само (ветка warpSoak) — здесь оно на всякий случай тоже
//  засчитано.
// ════════════════════════════════════════════════════════════════════════════


import { chosenFlameOn } from "./bronenosets-talents.mjs";
import { modsBaneTarget } from "./daemon-bane-mods.mjs";

/** Часы для разряда Эфирного Накопителя: бой и Раунд, время мира (rules/daemon-bane-mods.mjs). */
export function baneClock() {
  const c = globalThis.game?.combat;
  return { combatId: c?.started ? (c.id ?? "") : "", round: Number(c?.round) || 0,
    worldTime: Number(globalThis.game?.time?.worldTime) || 0 };
}

/** Моды, установленные на это оружие (соседние предметы владельца). */
const modsOn = weapon => weapon?.id
  ? [...(weapon.parent?.items ?? [])].filter(m => m?.type === "weaponMod" && m.system?.installedOn === weapon.id) : [];

/**
 * Моды оружия велят игнорировать Daemonic и Stuff of Nightmares у этой цели: разряд Эфирного
 * Накопителя ещё действует или Пентаграмматические Печати вписаны на её Бога / её Истинное Имя.
 */
export function weaponModsBaneTarget(weapon, target = null, now = baneClock()) {
  return modsBaneTarget(modsOn(weapon), target, now);
}

/**
 * Игнорирует ли оружие Трейт Stuff of Nightmares этой цели (Критические Эффекты): Избранное Пламя
 * Броненосца, разряд Эфирного Накопителя, Печати.
 */
export function bypassesStuffOfNightmares({ weapon = null, attacker = null, target = null, now } = {}) {
  if (!weapon) return false;
  if (attacker && weapon.system?.weaponClass === "melee" && chosenFlameOn(attacker)) return true;
  return weaponModsBaneTarget(weapon, target, now ?? baneClock());
}

const TB_KEY = "system.characteristics.t.bonusFx";
// «Daemonic / Демонический (X)», «Daemonic (+4) / Демонический» — но не
// Daemonic Dread / Uplink / Armament (другие Черты с тем же словом в начале).
const DAEMONIC_RE = /^daemonic\s*(\([^)]*\))?\s*(\/|$)/i;
const BYPASS_PROPS = new Set(["force", "sanctified", "warpWeapon"]);

/** Черта — именно Daemonic (X). */
export const isDaemonicTrait = item => item?.type === "trait" && DAEMONIC_RE.test(String(item?.name ?? "").trim());

/** Есть ли у актора Daemonic (X). */
export const hasDaemonicTrait = actor => [...(actor?.items ?? [])].some(isDaemonicTrait);

/**
 * Прибавка к T.b от Черт Daemonic (X) актора: сумма их включённых эффектов на
 * t.bonusFx. Черта без эффекта (старая копия) — её рейтинг.
 */
export function daemonicTbBonus(actor) {
  let total = 0;
  for (const item of actor?.items ?? []) {
    if (!isDaemonicTrait(item)) continue;
    const effects = [...(item.effects ?? [])];
    const changes = effects.filter(e => !e?.disabled).flatMap(e => e?.system?.changes ?? e?.changes ?? [])
      .filter(c => c?.key === TB_KEY);
    if (changes.length) total += changes.reduce((s, c) => s + (Number(c.value) || 0), 0);
    else if (!effects.length) total += Math.max(0, Number(item.system?.rating) || 0);
  }
  return Math.max(0, total);
}

/**
 * Игнорирует ли попадание Daemonic. `weapon` — предмет-оружие атакующего
 * (может не быть), `attacker` — актор атакующего (для естественного оружия).
 */
export function bypassesDaemonic({ weapon = null, attacker = null, psychicPowerType = null,
  sanctified = false, warpSoak = false, target = null, now } = {}) {
  if (sanctified || warpSoak) return true;
  if (psychicPowerType != null && psychicPowerType !== "") return true;
  if (!weapon) return false;
  // Эфирный Накопитель (разряд, 12 Раундов) и Пентаграмматические Печати (core стр. 225).
  if (weaponModsBaneTarget(weapon, target, now ?? baneClock())) return true;
  const props = [...(weapon.system?.weaponProps ?? []), ...(weapon.system?.daemonWeapon?.properties ?? [])];
  if (props.some(p => BYPASS_PROPS.has(typeof p === "string" ? p : p?.key))) return true;
  const dw = weapon.system?.daemonWeapon;
  if (dw?.bound || dw?.runic) return true;
  // Избранное Пламя Броненосца (core-13 п.6): «Это оружие игнорирует Трейты
  // Daemonic и Stuff of Nightmares» — рукопашное оружие, пока Пламя включено.
  if (attacker && weapon.system?.weaponClass === "melee" && chosenFlameOn(attacker)) return true;
  // Естественное оружие другого носителя Daemonic.
  // Daemonic Armament (Черта демонов): их оружие «считается естественным оружием
  // для Daemonic и Stuff of Nightmares» (Sahara 590-r0).
  const owner = attacker ?? weapon.parent;
  const armament = [...(owner?.items ?? [])].some(i => i?.type === "trait" && /^daemonic armament(?![a-z])/i.test(String(i?.name ?? "").trim()));
  const natural = !!weapon.getFlag?.("warhammer-dbc", "integralAttack") || armament;
  return natural && hasDaemonicTrait(owner);
}

/**
 * Иммунитет к ядам у цели — ТОЛЬКО от Daemonic (X)? Тогда попадание оружием-обходчиком
 * (Force/Sanctified/Warp, психосила, Демоническое/Руническое, естественное демона)
 * его игнорирует (Sahara daemonic-force-sanctified-warp-weapon, п.12): «игнорируют
 * дополнительный T.b и иммунитеты от этого Трейта». labels — ИСТОЧНИКИ (имена
 * предметов) правил, давших poison.immune (rules/flags.mjs::ruleFlagSources), не
 * подписи записей: подпись Черты Daemonic — «Иммунитет к ядам: …» (возврат QA 30.11).
 */
export function poisonImmunityOnlyDaemonic(actor, labels = []) {
  if (!hasDaemonicTrait(actor)) return false;
  const list = (labels ?? []).filter(Boolean);
  return list.length > 0 && list.every(l => DAEMONIC_RE.test(String(l).trim()));
}
