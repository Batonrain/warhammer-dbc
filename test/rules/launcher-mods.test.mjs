// test/rules/launcher-mods.test.mjs — моды И-12 (core стр. 171): Рикошетный Модуль, Инжектор Запала, Лафет.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { ricochetTalentSys, fuseOutcome, onGunCarriage, carriageItemIds, carriageBlocksRun } from "../../module/rules/launcher-mods.mjs";
import { grenadeCookingOffered, grenadierScatterReduce } from "../../module/rules/throwing-talents.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const mod = (effects, { host = "w1", name = "Мод", ...sys } = {}) =>
  ({ id: name, type: "weaponMod", name, system: { installedOn: host, requiresWorn: [], effects, ...sys } });
const actorWith = (...items) => ({ id: "a", items: Object.assign([...items], { filter: f => items.filter(f) }) });
const launcher = { id: "w1", type: "weapon", system: { weaponClass: "heavy", weaponType: "launcher", equipped: true } };
const talent = name => ({ type: "talent", name, system: {} });

describe("Рикошетный Модуль", () => {
  it("выстрел гранатомёта получает Grenade Cooking и Grenadier", () => {
    const a = actorWith(launcher, mod({ ricochetGrenade: true }), talent("Grenade Cooking / Выдержка Гранаты"), talent("Grenadier / Гренадер"));
    const fx = getModEffects(a, launcher);
    expect(fx.ricochetGrenade).toBe(true);
    const sys = ricochetTalentSys(launcher.system, fx);
    expect(grenadeCookingOffered(a, { sys, isMelee: false })).toBe(true);
    expect(grenadierScatterReduce(a, { sys, isMelee: false, bsBonus: 4 })).toBe(4);
  });
  it("без мода — Таланты гранат молчат", () => {
    const a = actorWith(launcher, talent("Grenade Cooking / Выдержка Гранаты"), talent("Grenadier / Гренадер"));
    const sys = ricochetTalentSys(launcher.system, getModEffects(a, launcher));
    expect(grenadeCookingOffered(a, { sys, isMelee: false })).toBe(false);
    expect(grenadierScatterReduce(a, { sys, isMelee: false, bsBonus: 4 })).toBe(0);
  });
});

describe("Инжектор Запала Безопасности", () => {
  it("ближе минимума — не взрывается; дальше максимума — подрыв раньше; между — как обычно", () => {
    expect(fuseOutcome(4, { min: 5, max: 50 })).toBe("inert");
    expect(fuseOutcome(51, { min: 5, max: 50 })).toBe("overrun");
    expect(fuseOutcome(20, { min: 5, max: 50 })).toBe("normal");
    expect(fuseOutcome(5, { min: 5, max: 50 })).toBe("normal");
  });
  it("незаданная граница не действует; неизвестная дистанция — как обычно", () => {
    expect(fuseOutcome(1, { min: 0, max: 0 })).toBe("normal");
    expect(fuseOutcome(999, { min: 3, max: 0 })).toBe("normal");
    expect(fuseOutcome(null, { min: 3, max: 10 })).toBe("normal");
  });
});

describe("Лафет", () => {
  it("оружие на лафете; его вес и лафета — вне Нагрузки; снаряжено — без Бега", () => {
    const a = actorWith(launcher, mod({ gunCarriage: true }, { name: "Лафет" }));
    expect(onGunCarriage(a, launcher)).toBe(true);
    expect([...carriageItemIds(a)].sort()).toEqual(["w1", "Лафет"].sort());
    expect(carriageBlocksRun(a)).toBe(true);
  });
  it("не снаряжено — Бег можно; лафет без носителя — не в счёт", () => {
    const stowed = { ...launcher, system: { ...launcher.system, equipped: false } };
    expect(carriageBlocksRun(actorWith(stowed, mod({ gunCarriage: true })))).toBe(false);
    expect(carriageItemIds(actorWith(mod({ gunCarriage: true }, { host: "нет" }))).size).toBe(0);
  });
});

describe("Пак: моды И-12 размечены", () => {
  const docs = allPackDocuments("weapon-mods");
  it("поля механики", () => {
    expect(docs.find(d => d.doc.name?.startsWith("Ricochet Module /")).doc.system.effects.ricochetGrenade).toBe(true);
    expect(docs.filter(d => d.doc.name?.startsWith("Safety Fuse Injector")).map(d => d.doc.system.effects.safetyFuse)).toEqual([true, true]);
    expect(docs.find(d => d.doc.name?.startsWith("Gun Carriage /")).doc.system.effects.gunCarriage).toBe(true);
  });
});

describe("Инжектор Запала: урон без подрыва по книге (ревью 01.12, core стр. 202)", () => {
  it("гранатомёт 1d10−1, ракетница 1d10+3", () => {
    const docs = allPackDocuments("weapon-mods");
    const fuses = docs.filter(d => d.doc.name?.startsWith("Safety Fuse Injector")).map(d => d.doc);
    expect(fuses.find(d => /Grenade/.test(d.name)).system.effects.fuseInertDamage).toBe("1d10-1");
    expect(fuses.find(d => !/Grenade/.test(d.name)).system.effects.fuseInertDamage).toBe("1d10+3");
    const a = actorWith(launcher, mod({ safetyFuse: true, fuseInertDamage: "1d10-1" }));
    expect(getModEffects(a, launcher).fuseInertDamage).toBe("1d10-1");
  });
});
