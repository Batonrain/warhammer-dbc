// module/rules/caltrops.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чеснок (core стр. 261, «Инструменты») — чистые правила.
//  «За полудействие персонаж может рассыпать сверток по площади 2х2м не более
//  S.b м от себя. Эта площадь становится трудным ландшафтом со штрафом –30,
//  требующим теста даже для передвижения полным движением (но не
//  полудвижением). Если этот тест провален, персонаж кроме того, что падает и
//  останавливается, еще и получает 1 непоглощаемого R Dmg в обе ноги, и до
//  конца боя или пока не вылечится считает весь ландшафт Трудным со штрафом
//  –40. Персонажи в жесткой броне на ногах игнорируют все штрафы чеснока».
//
//  Зона — Трудный Ландшафт с галочкой «Чеснок» (regions/difficult-terrain.mjs,
//  TERRAIN_PROPS.caltrops), тест — общий тест Ландшафта (combat/
//  movement-terrain.mjs). Хромота после провала — метка CALTROPS_HOBBLED_FLAG
//  {combatId}: держится до конца ЭТОГО боя (вне боя — до лечения) и снимается
//  любым лечением Ран (combat/heal-target.mjs::healActor).
//  [допущение] «весь ландшафт −40»: штраф зоны не мягче −40 (зона хуже −40
//  остаётся своей).
// ════════════════════════════════════════════════════════════════════════════

export const CALTROPS_FLAG = "caltrops";
export const CALTROPS_HOBBLED_FLAG = "caltropsHobbled";
export const CALTROPS_TERRAIN_KEY = "caltrops";
export const CALTROPS_MOD = -30;
export const CALTROPS_HOBBLED_MOD = -40;
export const CALTROPS_SIZE_M = 2;

/** Жёсткая броня на обеих ногах: надетая броня со свойством Hard и AP на ноге. */
export function hardArmourOnLegs(actor) {
  const hard = [...(actor?.items ?? [])].filter(i => i?.type === "armor" && i.system?.equipped && !i.system?.stored
    && (i.system?.properties ?? []).includes("hard"));
  const covers = key => hard.some(i => (Number(i.system?.[key]) || 0) > 0);
  return covers("leftLeg") && covers("rightLeg");
}

/**
 * Хромает ли от Чеснока сейчас. Метка боя живёт, пока идёт тот же бой; метка
 * вне боя (combatId "") — пока не вылечат.
 * @param {object} actor
 * @param {?string} combatId  текущий бой (game.combat?.id) или null
 */
export function caltropsHobbled(actor, combatId = null) {
  const f = actor?.flags?.["warhammer-dbc"]?.[CALTROPS_HOBBLED_FLAG];
  if (!f) return false;
  const own = String(f.combatId ?? "");
  return !own || own === String(combatId ?? "");
}

/** Штраф Ландшафта для хромающего: не мягче −40. */
export function hobbledTerrainMod(mod) {
  return Math.min(Number(mod) || 0, CALTROPS_HOBBLED_MOD);
}

/** Центр прямоугольника зоны дальше S.b м от центра токена? (в метрах) */
export function caltropsTooFar(distanceM, sBonus) {
  return Number(distanceM) > Math.max(0, Number(sBonus) || 0);
}
