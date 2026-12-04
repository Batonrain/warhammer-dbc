// module/rules/flame-eater.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Странная Неуязвимость, субмутация 8 «Пожиратель Пламени» (core стр. 448):
//  «За Реакцию, как реагирование на стрельбу, персонаж может широко раскрыть
//  рот и втянуть воздух, в течение Раунда втягивая в себя все стрелковые атаки,
//  наносящие E Dmg, летящие в него и в пределах 3м от него (но не со спины).
//  После Раунда … может за полное действие сделать стрелковую атаку с Rng 30м,
//  RoF S/-/-, Spray, имеющую Dmg и Pen как у самых мощных поглощённых им атак
//  (возможно двух разных для Dmg и Pen). Он не может снова пожирать пламя,
//  пока не выпустит то, что накопилось в нём».
//
//  Чистая часть: метка на акторе (flags.warhammer-dbc.flameEater), учёт
//  поглощённого, оружие «Выпущенное пламя». Обвязка — combat/flame-eater.mjs.
//
//  Метка: { combatId, round, absorbed, dmg, dmgAvg, subtype, pen, spent }
//   • combatId/round — Раунд пожирания («в течение Раунда»);
//   • absorbed — сколько попаданий втянуто; dmg/dmgAvg/subtype — самый мощный
//     урон (по среднему формулы), pen — самое большое Pen (может быть от
//     другой атаки — «возможно двух разных»).
// ════════════════════════════════════════════════════════════════════════════

import { summonFlagData } from "./summoned-weapon.mjs";

export const FLAME_EATER_CAPABILITY = "mutation.strangeInvulnerability.flameEater";
export const FLAME_EATER_FLAG = "flameEater";
export const FLAME_EATER_SUMMON = "flameEater";
/** «в пределах 3м от него». */
export const FLAME_EATER_RADIUS = 3;
/** «не со спины» — задняя половина обзора (передняя дуга 180°, как у щита). */
export const FLAME_EATER_FRONT_ARC = 180;

const n = v => Number(v) || 0;

/** Среднее формулы урона вида «2d10+4», «1d5−1», «12». Непонятные части не считаются. */
export function formulaAverage(formula) {
  const s = String(formula ?? "").replace(/\s+/g, "").replace(/[−–]/g, "-").toLowerCase();
  let total = 0;
  for (const m of s.matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
    if (m[3]) total += (m[1] === "-" ? -1 : 1) * (Number(m[2]) || 1) * (Number(m[3]) + 1) / 2;
    else if (m[5]) total += (m[4] === "-" ? -1 : 1) * Number(m[5]);
  }
  return total;
}

/**
 * Попадание, которое Пожиратель втягивает: стрелковая АТАКА оружием (карточка атаки несёт weaponUuid), E Dmg.
 * Урон без оружия — «хвост» психосилы, зона, Феномен, «Гаси Это!» — атакой не считается (ревью 04.12 п.1).
 */
export const flameEaterHitEligible = ({ melee = false, damageType = "", weaponUuid = "", psyTail = "" } = {}) =>
  !melee && damageType === "energy" && !!weaponUuid && !psyTail;

/** Есть ли что выпускать. */
export const flameEaterCharged = flag => n(flag?.absorbed) > 0;

/** Идёт Раунд пожирания (этот бой, этот Раунд). */
export function flameEaterAbsorbing(flag, { combatId = "", round = 0 } = {}) {
  return !!flag && !flag.spent && !!combatId && flag.combatId === combatId && n(flag.round) === n(round);
}

/** Почему сейчас нельзя начать пожирать ("" — можно). */
export function flameEaterStartBlock(flag, { combatId = "", round = 0 } = {}) {
  if (!combatId) return "Пожирать пламя можно только в бою (нужен Раунд).";
  if (flameEaterAbsorbing(flag, { combatId, round })) return "Уже пожирает пламя в этом Раунде.";
  if (flameEaterCharged(flag)) return "Сначала нужно выпустить накопленное пламя.";
  return "";
}

/** Метка начала пожирания. */
export const flameEaterStart = ({ combatId = "", round = 0 } = {}) =>
  ({ combatId, round: n(round), absorbed: 0, dmg: "", dmgAvg: 0, subtype: "", pen: 0 });

/** Втянуть попадание: самый мощный урон (по среднему) и самое большое Pen — по отдельности. */
export function flameEaterAbsorb(flag, { formula = "", subtype = "", pen = 0 } = {}) {
  const f = { ...(flag ?? {}) };
  const avg = formulaAverage(formula);
  if (formula && (!f.dmg || avg > n(f.dmgAvg))) { f.dmg = String(formula); f.dmgAvg = avg; f.subtype = subtype || ""; }
  f.pen = Math.max(n(f.pen), n(pen));
  f.absorbed = n(f.absorbed) + 1;
  return f;
}

/** Раунд пожирания прошёл — можно выпускать («После Раунда пожирания пламени»). */
export function flameEaterReady(flag, { combatId = "", round = 0 } = {}) {
  return flameEaterCharged(flag) && !flag.spent && !flameEaterAbsorbing(flag, { combatId, round });
}

/** Оружие «Выпущенное пламя»: Rng 30 м, RoF S/–/–, Spray, Dmg и Pen поглощённого; полное действие. */
export function flameEaterWeapon(flag, source) {
  return {
    name: "Выпущенное пламя (Пожиратель Пламени)", type: "weapon", img: "icons/svg/fire.svg",
    system: {
      weaponClass: "basic", weaponType: "", grips: "", range: 30,
      rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: flag?.dmg || "1d10", damageType: "energy", damageSubtype: flag?.subtype || "", penetration: n(flag?.pen),
      weaponProps: [{ key: "spray" }],
      magazineMax: 0, magazineCur: 0, reload: "",
      special: "Пожиратель Пламени (core стр. 448): атака — Полное действие; Dmg и Pen — самых мощных поглощённых атак. После выстрела пламя выпущено, можно пожирать снова.",
      weight: 0, quantity: 1, availability: 0, equipped: true, stored: false
    },
    flags: { "warhammer-dbc": { ...summonFlagData({ sourceId: source?.id ?? "", kind: FLAME_EATER_SUMMON }) } }
  };
}
