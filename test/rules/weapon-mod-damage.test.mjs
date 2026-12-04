// test/rules/weapon-mod-damage.test.mjs — урон модов по режиму огня и дистанции (справка «Моды оружия» И-2, core стр. 171).
import { describe, it, expect } from "vitest";
import { shotDamageEntry, modShotDamage } from "../../module/rules/weapon-mod-damage.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const coil = shotDamageEntry({ rofSingleDamageMod: 3, rofSemiDamageMod: 2, rofFullDamageMod: 1 });
const injector = shotDamageEntry({ rangeDamageMod: { short: 2, pointBlank: 3 }, rangeDamageType: "blast" });

describe("урон модов по выстрелу", () => {
  it("Кольцевой Ускоритель: +3/+2/+1 по режиму, в рукопашной — 0", () => {
    expect(["single", "semi", "full"].map(rofMode => modShotDamage([coil], { rofMode }))).toEqual([3, 2, 1]);
    expect(modShotDamage([coil], { rofMode: "single", isMelee: true })).toBe(0);
  });
  it("Инжектор Зарядов: +2 Короткая, +3 Упор/рукопашная, только X Dmg", () => {
    expect(modShotDamage([injector], { band: "short", damageType: "blast" })).toBe(2);
    expect(modShotDamage([injector], { band: "short", pointBlank: true, damageType: "blast" })).toBe(3);
    expect(modShotDamage([injector], { isMelee: true, damageType: "blast" })).toBe(3);
    expect(modShotDamage([injector], { band: "short", damageType: "energy" })).toBe(0);
    expect(modShotDamage([injector], { band: "long", damageType: "blast" })).toBe(0);
  });
  it("мод без таких полей — нет записи", () => {
    expect(shotDamageEntry({ damageMod: 2 })).toBeNull();
  });
  it("данные пака: Востроя +2 только одиночным, Ускоритель +3/2/1", () => {
    const docs = allPackDocuments("weapon-mods").map(d => d.doc);
    const vost = docs.find(d => d.name.startsWith("Pattern: Vostroyan"));
    expect(vost.system.effects).toMatchObject({ damageMod: 0, rofSingleDamageMod: 2 });
    expect(docs.find(d => d.name.startsWith("Ring Accelerator")).system.effects).toMatchObject({ rofSingleDamageMod: 3, rofSemiDamageMod: 2, rofFullDamageMod: 1 });
  });
});
