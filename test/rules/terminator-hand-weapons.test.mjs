// test/rules/terminator-hand-weapons.test.mjs
//
// Терминаторская броня (корбук, стр. 235, 584-43ee): «Может использовать в
// руках только: Combi-Bolter, Storm Bolter, Plasma Blaster, Volkite Charger,
// Reaper Autocannon, Rotor Cannon, Soulreaper Cannon, Assault Cannon, Storm
// Shield, Силовое и Психосиловое оружие. Может использовать двуручное оружие
// одной рукой как двумя.» Изящный Гигант снимает ограничение набора.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { terminatorWeaponBan, isTerminatorHandWeapon } from "../../module/rules/terminator-armour.mjs";
import { weaponHandsRequired } from "../../module/rules/hands.mjs";

function actorWith(...items) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  return { items: list, system: { characteristics: { s: { bonus: 8 } } }, getFlag: () => undefined };
}
const terminator = { id: "t1", type: "armor", name: "Mk IV Tartaros / Мк IV Тартарос", system: { equipped: true, armorType: "power" } };
const aquila = { id: "a1", type: "armor", name: "Mk VII Aquila / Мк VII Аквила", system: { equipped: true, armorType: "power" } };
const giant = { type: "trait", name: "Graceful Giant / Изящный Гигант", system: {} };
const weapon = (name, sys = {}) => ({
  id: name, type: "weapon", name, flags: {}, getFlag: () => undefined,
  system: { weaponClass: "basic", weaponType: "bolt", weaponProps: [], grips: "", ...sys }
});

describe("оружие в руках Терминатора", () => {
  it("список книги, силовое и психосиловое — можно", () => {
    for (const w of [weapon("Storm Bolter / Шторм Болтер"), weapon("Combi-Bolter / Комби-Болтер (Астартес)"),
      weapon("Assault Cannon / Штурмовая Пушка", { weaponClass: "heavy" }),
      weapon("Thunder Hammer / Громовой Молот", { weaponClass: "melee", weaponType: "power" }),
      weapon("Force Sword / Психосиловой Меч", { weaponClass: "melee", weaponType: "psychic" })]) {
      expect(isTerminatorHandWeapon(w), w.name).toBe(true);
      expect(terminatorWeaponBan(actorWith(terminator), w), w.name).toBe("");
    }
  });
  it("болтер в Терминаторской броне — отказ с причиной", () => {
    expect(terminatorWeaponBan(actorWith(terminator), weapon("Boltgun / Болтер"))).toMatch(/Терминаторской броне/);
  });
  it("Изящный Гигант снимает ограничение", () => {
    expect(terminatorWeaponBan(actorWith(terminator, giant), weapon("Boltgun / Болтер"))).toBe("");
  });
  it("в обычной силовой броне ограничения нет", () => {
    expect(terminatorWeaponBan(actorWith(aquila), weapon("Boltgun / Болтер"))).toBe("");
  });
  it("двуручное занимает одну руку только в Терминаторской броне", () => {
    const hammer = weapon("Thunder Hammer / Громовой Молот", { weaponClass: "melee", weaponType: "power", grips: "2р" });
    expect(weaponHandsRequired(hammer, actorWith(aquila))).toBe(2);
    expect(weaponHandsRequired(hammer, actorWith(terminator))).toBe(1);
    const cannon = weapon("Assault Cannon / Штурмовая Пушка", { weaponClass: "heavy", grips: "2р" });
    expect(weaponHandsRequired(cannon, actorWith(aquila))).toBe(2);
    expect(weaponHandsRequired(cannon, actorWith(terminator))).toBe(1);
  });
});
