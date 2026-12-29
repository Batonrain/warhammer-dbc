// module/rules/possession-weapon-gifts.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Дары Одержимого для оружия (Разобрать m9zer). Книга (possession.mjs):
//    Слияние — «Рукопашное оружие сливается с рукой: Reinforced, … получает
//      Дары-усилители»;
//    Варп-Пламя — «наносит E(Fl) и получает Flame»;
//    Демонический Яд — «Felling (½Cor.b, окр.▲) и Toxic (½Cor.b, окр.▲)»;
//    Молниевое Поле — «+2 Dmg и Pen, наносит E, получает Power Field»;
//    Лезвия Душ — «Warp Weapon, но урон уменьшается до поглощения вдвое».
//
//  Усилители ложатся на слитое оружие: его id хранит флаг актора
//  FUSED_WEAPON_FLAG (кнопка Дара «Слияние», combat/possession-fusion.mjs).
//  Действуют, пока демон проявлен, — источник правил отдаёт grantWeaponProp
//  на атаку именно этим оружием. Урон, Пробиваемость и тип урона записи
//  правил не выражают (в Конструкторе нет вида «урон/Pen/тип урона оружия»),
//  поэтому их отдаёт possessionWeaponGiftDamage, а складывает в атаку
//  combat/attack.mjs — тем же приёмом, что Броненосец (bronenosets-talents.mjs).
//  Рука-Пушка втягивает оружие в предплечье тем же порядком: Reinforced, Wrist
//  и те же усилители (метка оружия gunArmSource, rules/gun-arm.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName, manifestedGift } from "./predicates.mjs";
import { isGunArmWeapon } from "./gun-arm.mjs";

export const FUSED_WEAPON_FLAG = "possessionFusedWeapon";
const NS = "warhammer-dbc";

// Имена — литералами в itemHasName: по ним Дар опознаёт и замер досягаемости (tools/capability-reachability.mjs).
const GIFT_TESTS = {
  "Слияние":         i => itemHasName(i, "Fusion"),
  "Рука-Пушка":      i => itemHasName(i, "Gun Arm"),
  "Варп-Пламя":      i => itemHasName(i, "Warpflame"),
  "Демонический Яд": i => itemHasName(i, "Daemonic Venom"),
  "Молниевое Поле":  i => itemHasName(i, "Lightning Field"),
  "Лезвия Душ":      i => itemHasName(i, "Blades of the Soul")
};
const hasGift = (actor, ru) => [...(actor?.items ?? [])].some(i => i?.type === "talent" && GIFT_TESTS[ru](i))
  && manifestedGift(actor, ru);

/**
 * Дар «Богомолья Коса» (core стр. 131): +10 на Захват и атакующие действия Борьбы за каждую руку-косу.
 * shortcut: считаются все косы, а не только те, что держат цель; «удар косой на действие Борьбы цели» — текстом.
 */
export function mantisScytheGrappleBonus(actor) {
  if (!manifestedGift(actor, "Богомолья Коса")) return 0;
  return 10 * [...(actor?.items ?? [])].filter(i => i?.type === "talent" && itemHasName(i, "Mantis Scythe")
    && !i.flags?.[NS]?.giftOff).length;
}

/** Рука Клешни — флаг предмета-Дара ("left"/"right"); ответ Сергея 26.12 (11А): выбор в окне, по умолчанию правая. */
export const CLAW_SIDE_FLAG = "clawSide";
const clawGiftItem = actor => [...(actor?.items ?? [])].find(i => i?.type === "talent" && itemHasName(i, "Pincer"));
export function clawSideOf(actor) {
  return clawGiftItem(actor)?.flags?.[NS]?.[CLAW_SIDE_FLAG] === "left" ? "left" : "right";
}

/** Дар «Клешня» (core стр. 131): «+4 AP на руке» — только рука-клешня и только в Проявлении. */
export function pincerArmourByArm(actor) {
  const on = manifestedGift(actor, "Клешня") ? 4 : 0;
  const left = clawSideOf(actor) === "left";
  return { leftArm: left ? on : 0, rightArm: left ? 0 : on };
}

/** Дар «Клешня» (core стр. 131): +30 к S в тестах и атаках сжатием клешни — 0, если оружие не Клешня. */
export function pincerSqueezeBonus(actor, weapon) {
  return weapon && itemHasName(weapon, "Pincer") && manifestedGift(actor, "Клешня") ? 30 : 0;
}

/**
 * Дар «Слияние» держит это оружие прямо сейчас: «нельзя менять хват,
 * двуручное — одной рукой» (595-r13) — тот же «1р», что у Руки Смерти.
 */
export function fusionGiftHolds(item) {
  const actor = item?.parent ?? item?.actor ?? null;
  return !!actor && item?.type === "weapon" && fusedWeaponId(actor) === item.id && hasGift(actor, "Слияние");
}

export function fusedWeaponId(actor) {
  return String(actor?.flags?.[NS]?.[FUSED_WEAPON_FLAG] ?? actor?.getFlag?.(NS, FUSED_WEAPON_FLAG) ?? "");
}

/** Оружие, вросшее Даром «Рука-Пушка», сейчас под Даром. */
const gunArmHolds = (actor, weapon) => isGunArmWeapon(weapon) && hasGift(actor, "Рука-Пушка");
/** Оружие держит Дар «Слияние» или «Рука-Пушка». */
const giftHolds = (actor, weapon) => !!weapon
  && ((!!fusedWeaponId(actor) && weapon.id === fusedWeaponId(actor) && hasGift(actor, "Слияние")) || gunArmHolds(actor, weapon));

/** Свойства, которые Дары дают слитому оружию сейчас: [{key, rating, label}]. */
export function possessionWeaponGiftProps(actor, weapon) {
  if (!giftHolds(actor, weapon)) return [];
  const half = Math.ceil((Number(actor?.system?.corruptionBonus) || 0) / 2);
  const gun = gunArmHolds(actor, weapon);
  const out = [{ key: "reinforced", rating: "", label: gun ? "Дар: Рука-Пушка" : "Дар: Слияние" }];
  if (gun) out.push({ key: "wrist", rating: "", label: "Дар: Рука-Пушка" });
  if (hasGift(actor, "Варп-Пламя")) out.push({ key: "flame", rating: "1d10", label: "Дар: Варп-Пламя" });
  if (hasGift(actor, "Демонический Яд") && half > 0) {
    out.push({ key: "felling", rating: half, label: "Дар: Демонический Яд" });
    out.push({ key: "toxic", rating: half, label: "Дар: Демонический Яд" });
  }
  if (hasGift(actor, "Молниевое Поле")) out.push({ key: "powerField", rating: "", label: "Дар: Молниевое Поле" });
  if (hasGift(actor, "Лезвия Душ")) out.push({ key: "warpWeapon", rating: "", label: "Дар: Лезвия Душ" });
  return out;
}

/** Источник правил: атака слитым оружием в Проявлении получает свойства Даров. */
export function possessionWeaponGiftRules(actor, ctx = {}) {
  return possessionWeaponGiftProps(actor, ctx.weapon).map((p, n) => ({
    id: `possessionWeaponGift.${p.key}.${n}`, label: p.label, when: {},
    effects: [{ kind: "grantWeaponProp", target: "attack", propKey: p.key, rating: p.rating }]
  }));
}

/**
 * Урон слитого оружия от Даров (Sahara 584-e-e-fl-2-dmg-pen):
 *   Молниевое Поле — +2 Dmg и Pen, тип E;
 *   Варп-Пламя — тип E(Fl). Оба вместе — E(Fl): Fl лишь уточняет тот же E,
 *     а +2 Dmg/Pen Молниевого Поля остаются;
 *   Лезвия Душ — урон до поглощения вдвое (окр.▲), halve.
 * @returns {{dmg:number, pen:number, damageType:string, damageSubtype:string, halve:boolean, note:string}}
 */
export function possessionWeaponGiftDamage(actor, weapon) {
  const out = { dmg: 0, pen: 0, damageType: "", damageSubtype: "", halve: false, note: "" };
  if (!giftHolds(actor, weapon)) return out;
  const parts = [];
  if (hasGift(actor, "Молниевое Поле")) {
    out.dmg += 2; out.pen += 2; out.damageType = "energy";
    parts.push("Молниевое Поле: +2 Dmg и Pen, урон E");
  }
  if (hasGift(actor, "Варп-Пламя")) {
    out.damageType = "energy"; out.damageSubtype = "flame";
    parts.push("Варп-Пламя: урон E(Fl)");
  }
  if (hasGift(actor, "Лезвия Душ")) {
    out.halve = true;
    parts.push("Лезвия Душ: урон до поглощения вдвое (окр.▲)");
  }
  if (parts.length) out.note = `👹 Дары-усилители — ${parts.join("; ")} (уже в уроне).`;
  return out;
}
