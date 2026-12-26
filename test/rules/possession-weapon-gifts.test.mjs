// Дары Одержимого для оружия: усилители на слитом оружии в Проявлении (Разобрать m9zer).
import { describe, it, expect } from "vitest";
import { possessionWeaponGiftProps, possessionWeaponGiftRules, possessionWeaponGiftDamage } from "../../module/rules/possession-weapon-gifts.mjs";

const actor = (manifested, fused = "w1",
  gifts = ["Fusion / Дар: Слияние", "Daemonic Venom / Дар: Демонический Яд", "Blades of the Soul / Дар: Лезвия Душ"]) => ({
  type: "character",
  flags: { "warhammer-dbc": { possessionFusedWeapon: fused } },
  system: { possessed: true, possession: { manifested }, corruptionBonus: 5 },
  items: gifts.map(name => ({ type: "talent", name }))
});
const weapon = { id: "w1", system: { weaponClass: "melee" } };

describe("Дары-усилители", () => {
  it("в Проявлении слитое оружие получает свойства", () => {
    const keys = possessionWeaponGiftProps(actor(true), weapon).map(p => `${p.key}${p.rating ? `(${p.rating})` : ""}`);
    expect(keys).toEqual(["reinforced", "felling(3)", "toxic(3)", "warpWeapon"]);
  });
  it("другое оружие и без Проявления — ничего", () => {
    expect(possessionWeaponGiftProps(actor(true), { id: "w2" })).toEqual([]);
    expect(possessionWeaponGiftProps(actor(false), weapon)).toEqual([]);
  });
  it("правила — grantWeaponProp на атаку", () => {
    const rules = possessionWeaponGiftRules(actor(true), { weapon });
    expect(rules.every(r => r.effects[0].kind === "grantWeaponProp" && r.effects[0].target === "attack")).toBe(true);
  });
});

// Sahara 584-e-e-fl-2-dmg-pen: урон, Пробиваемость и тип урона слитого оружия.
describe("Дары-усилители: урон и тип урона", () => {
  const FUSION = "Fusion / Дар: Слияние";
  it("Молниевое Поле: +2 Dmg, +2 Pen, тип E без подвида", () => {
    const d = possessionWeaponGiftDamage(actor(true, "w1", [FUSION, "Lightning Field / Дар: Молниевое Поле"]), weapon);
    expect(d).toMatchObject({ dmg: 2, pen: 2, damageType: "energy", damageSubtype: "", halve: false });
    expect(d.note).toMatch(/Молниевое Поле/);
  });
  it("Варп-Пламя: тип E(Fl); с Молниевым Полем подвид Fl остаётся", () => {
    expect(possessionWeaponGiftDamage(actor(true, "w1", [FUSION, "Warpflame / Дар: Варп-Пламя"]), weapon))
      .toMatchObject({ dmg: 0, pen: 0, damageType: "energy", damageSubtype: "flame" });
    expect(possessionWeaponGiftDamage(actor(true, "w1",
      [FUSION, "Warpflame / Дар: Варп-Пламя", "Lightning Field / Дар: Молниевое Поле"]), weapon))
      .toMatchObject({ dmg: 2, pen: 2, damageType: "energy", damageSubtype: "flame" });
  });
  it("Лезвия Душ: урон до поглощения вдвое", () => {
    expect(possessionWeaponGiftDamage(actor(true), weapon).halve).toBe(true);
  });
  it("без Проявления, без Слияния или другим оружием — ничего", () => {
    const none = { dmg: 0, pen: 0, damageType: "", damageSubtype: "", halve: false, note: "" };
    expect(possessionWeaponGiftDamage(actor(false), weapon)).toEqual(none);
    expect(possessionWeaponGiftDamage(actor(true), { id: "w2" })).toEqual(none);
    expect(possessionWeaponGiftDamage(actor(true, "w1", ["Lightning Field / Дар: Молниевое Поле"]), weapon)).toEqual(none);
  });
});

// 595-r13: слитое Даром оружие — хват не меняется, только «1р» (как Рука Смерти).
import { fusionGiftHolds } from "../../module/rules/possession-weapon-gifts.mjs";
import { currentMeleeGrip } from "../../module/rules/hands.mjs";
describe("Слияние: хват", () => {
  const sword = parent => ({ id: "w1", type: "weapon", parent, system: { weaponClass: "melee", grips: "2р, Об" }, getFlag: (_n, k) => (k === "hudGrip" ? "Об" : undefined) });
  it("в Проявлении слитое оружие держится «1р», хват из HUD не читается", () => {
    const w = sword(actor(true));
    expect(fusionGiftHolds(w)).toBe(true);
    expect(currentMeleeGrip(w)).toBe("1р");
  });
  it("вне Проявления — обычный хват", () => {
    const w = sword(actor(false));
    expect(fusionGiftHolds(w)).toBe(false);
    expect(currentMeleeGrip(w)).toBe("Об");
  });
});

// Аудит 25.12, BUG 4 (core стр. 131): Богомолья Коса и Клешня.
import { mantisScytheGrappleBonus, pincerSqueezeBonus } from "../../module/rules/possession-weapon-gifts.mjs";
describe("Богомолья Коса и Клешня", () => {
  const scythe = "Mantis Scythe / Дар: Богомолья Коса";
  it("+10 на Захват за каждую косу, только в Проявлении, выключенная не в счёт", () => {
    expect(mantisScytheGrappleBonus(actor(true, "", [scythe, scythe]))).toBe(20);
    expect(mantisScytheGrappleBonus(actor(false, "", [scythe]))).toBe(0);
    const a = actor(true, "", [scythe, scythe]);
    a.items[1].flags = { "warhammer-dbc": { giftOff: true } };
    expect(mantisScytheGrappleBonus(a)).toBe(10);
  });
  it("Клешня: +30 S при сжатии только клешнёй", () => {
    const a = actor(true, "", ["Pincer / Дар: Клешня"]);
    expect(pincerSqueezeBonus(a, { type: "weapon", name: "Pincer / Клешня" })).toBe(30);
    expect(pincerSqueezeBonus(a, { type: "weapon", name: "Power Fist / Силовой Кулак" })).toBe(0);
    expect(pincerSqueezeBonus(actor(false, "", ["Pincer / Дар: Клешня"]), { type: "weapon", name: "Pincer / Клешня" })).toBe(0);
  });
});

// Ответ Сергея 26.12 (11А): +4 брони Клешни — на выбранную руку (флаг Дара clawSide, по умолчанию правая).
import { clawSideOf, pincerArmourByArm, CLAW_SIDE_FLAG } from "../../module/rules/possession-weapon-gifts.mjs";
describe("Клешня: какая рука получает +4 брони", () => {
  const claw = "Pincer / Дар: Клешня";
  it("по умолчанию правая, в Проявлении +4", () => {
    const a = actor(true, "", [claw]);
    expect(clawSideOf(a)).toBe("right");
    expect(pincerArmourByArm(a)).toEqual({ leftArm: 0, rightArm: 4 });
  });
  it("выбрана левая — +4 на левую; без Проявления — ничего", () => {
    const a = actor(true, "", [claw]);
    a.items[0].flags = { "warhammer-dbc": { [CLAW_SIDE_FLAG]: "left" } };
    expect(pincerArmourByArm(a)).toEqual({ leftArm: 4, rightArm: 0 });
    expect(pincerArmourByArm(actor(false, "", [claw]))).toEqual({ leftArm: 0, rightArm: 0 });
  });
});
