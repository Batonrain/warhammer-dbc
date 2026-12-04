// test/rules/integrated-gun.test.mjs — встроенный ствол Древкопушки / Ствола-рукоятки (core стр. 222, вариант Б Сергея 01.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { integratedReload, integratedProps, integrateGuestOk, integratedBalanceMod, buildIntegratedProfile,
  integratedProfileOf, integratedGripBlock, INTEGRATE } from "../../module/rules/integrated-gun.mjs";
import { sysWithProfileFire, attackIsMelee } from "../../module/combat/weapon-profiles.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";

const gun = (cls, extra = {}) => ({ type: "weapon", id: "g1", name: "Автопистолет", system: {
  weaponClass: cls, rof_single: 1, rof_semi: 3, rof_full: 6, magazineMax: 18, magazineCur: 18, reload: "1",
  damage: "1d10+2", damageType: "impact", penetration: 0, range: 30, weight: 1.5, weaponType: "solid",
  weaponProps: [{ key: "accurate" }, { key: "reliable" }], ...extra } });

describe("правило встроенного ствола", () => {
  it("Rld ×2 не дольше 10", () => {
    expect(integratedReload("½")).toBe("1");
    expect(integratedReload("2")).toBe("4");
    expect(integratedReload("6")).toBe("10");
  });
  it("−Accurate, +Inaccurate", () => {
    expect(integratedProps([{ key: "accurate" }, { key: "reliable" }]).map(p => p.key)).toEqual(["reliable", "inaccurate"]);
  });
  it("Древкопушка: пистолет или винтовка; Ствол-рукоятка: только пистолет с Компактным", () => {
    expect(integrateGuestOk(INTEGRATE.POLEARM, gun("basic"))).toBe(true);
    expect(integrateGuestOk(INTEGRATE.POLEARM, gun("heavy"))).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BLADE, gun("pistol"))).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BLADE, gun("pistol"), ["Compact / Компактное"])).toBe(true);
    expect(integrateGuestOk(INTEGRATE.BLADE, gun("basic"), ["Compact / Компактное"])).toBe(false);
  });
  it("винтовка без Combi в древке — Баланс −1; пистолет и Combi — 0", () => {
    expect(integratedBalanceMod(INTEGRATE.POLEARM, gun("basic").system)).toBe(-1);
    expect(integratedBalanceMod(INTEGRATE.POLEARM, gun("basic", { weaponProps: [{ key: "combi" }] }).system)).toBe(0);
    expect(integratedBalanceMod(INTEGRATE.POLEARM, gun("pistol").system)).toBe(0);
    expect(integratedBalanceMod(INTEGRATE.BLADE, gun("basic").system)).toBe(0);
  });
  it("профиль Ствола-рукоятки: Clip 1, Rld 2, свой ствол, только Обратный Хват", () => {
    const p = buildIntegratedProfile(INTEGRATE.BLADE, gun("pistol").system, "Автопистолет", "mod1", { _id: "g1" });
    expect(p).toMatchObject({ ownFire: true, fireClass: "pistol", magazineMax: 1, magazineCur: 1, reload: "2",
      reverseGripOnly: true, integratedModId: "mod1", label: "Ствол: Автопистолет" });
    expect(p.weaponProps.map(x => x.key)).toEqual(["reliable", "inaccurate"]);
    expect(integratedGripBlock(p, "1р")).toMatch(/Обратном Хвате/);
    expect(integratedGripBlock(p, "Об")).toBe("");
    const host = { system: { profiles: [{ label: "Посох" }, p] } };
    expect(integratedProfileOf(host, "mod1")?.idx).toBe(1);
    expect(integratedProfileOf(host, "other")).toBeNull();
  });
  it("выстрел из профиля — стрелковая атака классом ствола", () => {
    const p = buildIntegratedProfile(INTEGRATE.POLEARM, gun("basic").system, "Лазган", "mod1", { _id: "g1" });
    const sys = sysWithProfileFire({ weaponClass: "melee", damage: "1d10+4" }, p);
    expect(sys.weaponClass).toBe("basic");
    expect(attackIsMelee(sys, { profile: p })).toBe(false);
    expect(attackIsMelee({ weaponClass: "melee" }, { profile: null })).toBe(true);
  });
  it("моды клинка на выстрел ствола не действуют, Баланс носителя −1 от винтовки", () => {
    const lathe = { id: "lathe", type: "weaponMod", name: "Латейская Сталь", system: { installedOn: "h1", requiresWorn: [], effects: { damageMod: 2 } } };
    const actor = { id: "a", items: Object.assign([lathe], { filter: f => [lathe].filter(f) }) };
    const p = buildIntegratedProfile(INTEGRATE.POLEARM, gun("basic").system, "Лазган", "mod1", { _id: "g1" });
    const host = { id: "h1", system: { profiles: [p] } };
    expect(getModEffects(actor, host).damageMod).toBe(2);
    expect(getModEffects(actor, host).balanceMod).toBe(-1);
    expect(getModEffects(actor, host, { profile: p }).damageMod).toBe(0);
    expect(getModEffects(actor, host, { profile: p }).balanceMod).toBe(0);
  });
});
