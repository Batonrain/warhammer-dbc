// test/rules/weapon-mod-profile.test.mjs — мод оружия только на нужных профилях (справка «Моды оружия» И-1, core стр. 207).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { modProfileMatches, stabilizedDamage } from "../../module/rules/weapon-mod-profile.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../module/combat/weapon-mods.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const glaive = { id: "w1", system: { damageType: "rending", damageSubtype: "", weaponProps: [{ key: "primitive" }] } };
const staff = { label: "Посох", damageType: "impact", damageSubtype: "crushing", weaponProps: [{ key: "primitive" }, { key: "concussive", rating: 2 }] };

describe("фильтр профиля", () => {
  it("пустой — на всех; по типу урона, свойствам, подписи", () => {
    expect(modProfileMatches({}, glaive)).toBe(true);
    expect(modProfileMatches({ damageTypes: ["rending"] }, glaive)).toBe(true);
    expect(modProfileMatches({ damageTypes: ["rending"] }, glaive, staff)).toBe(false);
    expect(modProfileMatches({ props: ["tearing"] }, glaive)).toBe(false);
    expect(modProfileMatches({ subtypes: ["crushing"], props: ["primitive"], excludeLabels: ["Посох"] }, glaive, staff)).toBe(false);
    expect(modProfileMatches({ subtypes: ["crushing"], props: ["primitive"], excludeLabels: ["Посох"] }, glaive, { ...staff, label: "Молот" })).toBe(true);
    // сам Посох (основной профиль) — тоже исключён (ревью 01.12)
    const staffWeapon = { name: "Staff / Посох", system: { damageType: "impact", damageSubtype: "crushing", weaponProps: [{ key: "primitive" }] } };
    expect(modProfileMatches({ subtypes: ["crushing"], props: ["primitive"], excludeLabels: ["Посох"] }, staffWeapon)).toBe(false);
  });
});

describe("Латейская Сталь на глефе: бонус только на лезвии, не на посохе", () => {
  const mod = { id: "m", type: "weaponMod", name: "Lathe Steel / Латейская Сталь", system: { installedOn: "w1", requiresWorn: [],
    effects: { damageMod: 2, penMod: 3, addProps: [{ key: "reinforced" }], removeProps: ["primitive"], profileFilter: { damageTypes: ["rending"] } } } };
  const actor = { id: "a", items: Object.assign([mod], { filter: f => [mod].filter(f) }) };
  it("лезвие (основной профиль) +2/+3, посох — 0", () => {
    expect(getModEffects(actor, glaive)).toMatchObject({ damageMod: 2, penMod: 3 });
    expect(getModEffects(actor, glaive, { profile: staff })).toMatchObject({ damageMod: 0, penMod: 0 });
  });
});

describe("Телдритовый Сердечник: +1 Concussive, только если есть", () => {
  it("есть Concussive — рейтинг +1; нет — не добавляется", () => {
    const fx = { addProps: [], removeProps: [], concussiveBonus: 1 };
    expect(mergeWeaponPropEntries({ system: { weaponProps: [{ key: "concussive", rating: 2 }] } }, fx).find(p => p.key === "concussive").rating).toBe(3);
    expect(mergeWeaponPropEntries({ system: { weaponProps: [] } }, fx).find(p => p.key === "concussive")).toBeUndefined();
  });
});

describe("данные пака", () => {
  const byEn = en => allPackDocuments("weapon-mods").map(d => d.doc).filter(d => d.name.startsWith(`${en} /`));
  it("7 модов несут фильтр по книге", () => {
    expect(byEn("Kraken Teeth")[0].system.effects.profileFilter.props).toEqual(["tearing"]);
    expect(byEn("Lathe Teeth")[0].system.effects.profileFilter.damageTypes).toEqual(["rending"]);
    expect(byEn("Teldrite Core")[0].system.effects.concussiveBonus).toBe(1);
    const hardened = byEn("Reinforced").find(d => d.name.includes("Усиленное"));
    expect(hardened.system.effects.profileFilter).toMatchObject({ subtypes: ["crushing"], excludeLabels: ["Посох"] });
  });
});

describe("Стабилизатор Силового Поля (И-5)", () => {
  it("E лезвием → R, бойком/посохом → I(Cr); не E — без изменений", () => {
    const sword = { name: "Power Sword / Силовой Меч", system: { meleeCategory: "Меч" } };
    const flail = { name: "Power Flail / Силовой Кистень", system: { meleeCategory: "Кистень" } };
    expect(stabilizedDamage(sword, null, "energy")).toEqual({ damageType: "rending", damageSubtype: "" });
    expect(stabilizedDamage(flail, null, "energy")).toEqual({ damageType: "impact", damageSubtype: "crushing" });
    expect(stabilizedDamage({ system: { meleeCategory: "Глефа" } }, { label: "Посох" }, "energy").damageType).toBe("impact");
    expect(stabilizedDamage(sword, null, "rending")).toBeNull();
    const pfs = allPackDocuments("weapon-mods").map(d => d.doc).find(d => d.name.startsWith("Power Field Stabilizer"));
    expect(pfs.system.effects).toMatchObject({ powerFieldStabilizer: true, damageMod: -2 });
  });
});

describe("Дуэльная Рукоятка (И-9): +5 к Парированию только подстроенному", () => {
  const mod = { id: "m", type: "weaponMod", name: "Dueling Grip / Дуэльная Рукоятка", system: { installedOn: "w1", requiresWorn: [],
    effects: { fittedToId: "a", fittedBonus: 0, parryFittedMod: 5 } } };
  const sword = { id: "w1", system: { damageType: "rending", weaponProps: [] } };
  const actorOf = id => ({ id, items: Object.assign([mod], { filter: f => [mod].filter(f) }) });
  it("владелец +5, чужой — 0, атака не меняется", () => {
    expect(getModEffects(actorOf("a"), sword)).toMatchObject({ parryMod: 5, attackMod: 0 });
    expect(getModEffects(actorOf("b"), sword)).toMatchObject({ parryMod: 0, attackMod: 0 });
  });
});
