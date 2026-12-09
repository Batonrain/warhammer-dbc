// test/rules/plasma-mods.test.mjs — моды И-11 (core стр. 171): перегрев плазмы, Реактор Риза,
// Настройка Мощности и Паттерн Риза.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { getModEffects, mergeWeaponPropEntries } from "../../module/combat/weapon-mods.mjs";
import { sysWithModRof } from "../../module/rules/weapon-mod-mode.mjs";
import { heatsinkMods, weaponHot, capacitorExpired, CAPACITOR_ROUNDS } from "../../module/combat/plasma-heatsink.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const mod = (effects, { host = "w1", name = "Мод", ...sys } = {}) =>
  ({ id: name, type: "weaponMod", name, system: { installedOn: host, requiresWorn: [], effects, ...sys } });
const actorWith = (...items) => ({ id: "a", items: Object.assign([...items], { filter: f => items.filter(f) }) });
const gun = { id: "w1", system: { weaponProps: [{ key: "overheats" }] } };
// Настройка Мощности — прежний механизм (rules/power-setting.mjs): мод по имени из пака, режим — флаг оружия.
const TUNING = mod({}, { name: "Power Tuning / Настройка Мощности" });
const lasgun = powerMode => ({ id: "w1", type: "weapon", system: { weaponClass: "basic", weaponType: "laser" },
  flags: { "warhammer-dbc": { powerMode } } });

describe("Настройка Мощности и Паттерн Риза", () => {
  it("Перегрузка: Dmg+2, Pen+2, Надёжность −2, Surge (4) — один раз", () => {
    const fx = getModEffects(actorWith(TUNING), lasgun("overload"));
    expect(fx).toMatchObject({ damageMod: 2, penMod: 2, reliabilityMod: -2 });
    expect(fx.addProps.filter(p => p.key === "surge")).toEqual([{ key: "surge", rating: 4, rating2: 0 }]);
  });
  it("с Паттерном Риза: Усиление без −1, Перегрузка −1 и Surge (3)", () => {
    const riza = mod({ rizaTuning: true }, { name: "Риза" });
    expect(getModEffects(actorWith(TUNING, riza), lasgun("boost")).reliabilityMod).toBe(0);
    const over = getModEffects(actorWith(TUNING, riza), lasgun("overload"));
    expect(over.reliabilityMod).toBe(-1);
    expect(over.addProps).toContainEqual({ key: "surge", rating: 3, rating2: 0 });
  });
  it("режим обычный — ничего", () => {
    expect(getModEffects(actorWith(TUNING), lasgun("")).damageMod).toBe(0);
  });
  // core стр. 171, Лонглаз: «Lucius – RoF уменьшается до S/–/–, Настройка мощности перманентно в режиме
  // Перегрузки (Dmg +2, Pen +2, Surge (4)), но без обычного штрафа –2 к Надежности».
  it("Паттерн Люций: всегда Перегрузка без −2 Надёжности, переключатель режима не добавляет вторую", () => {
    const lucius = mod({ luciusTuning: true }, { name: "Люций" });
    for (const mode of ["", "boost", "overload"]) {
      const fx = getModEffects(actorWith(TUNING, lucius), lasgun(mode));
      expect(fx).toMatchObject({ damageMod: 2, penMod: 2, reliabilityMod: 0, rofSingleOnly: true });
      expect(fx.addProps.filter(p => p.key === "surge")).toEqual([{ key: "surge", rating: 4, rating2: 0 }]);
    }
    // Лонглаз без мода Настройки Мощности (пометка в «Особенностях») — то же.
    expect(getModEffects(actorWith(lucius), lasgun("")).damageMod).toBe(2);
    expect(sysWithModRof({ rof_single: 1, rof_semi: 3, rof_full: 0 }, { rofSingleOnly: true })).toMatchObject({ rof_semi: 0, rof_full: 0 });
  });
  it("пак: Паттерн Люций несёт luciusTuning и не дублирует числа своими эффектами", () => {
    const e = allPackDocuments("weapon-mods").find(d => d.doc.name?.startsWith("Pattern: Lucius")).doc.system.effects;
    expect(e.luciusTuning).toBe(true);
    expect([e.damageMod, e.penMod, (e.addProps ?? []).length]).toEqual([0, 0, 0]);
  });
});

describe("Реактор Модели Риза", () => {
  it("снимает Overheats и Recharge у Maximal", () => {
    const fx = getModEffects(actorWith(mod({ removeProps: ["overheats"], maximalNoRecharge: true })), gun);
    expect(fx.maximalNoRecharge).toBe(true);
    expect(mergeWeaponPropEntries(gun, fx).some(e => e.key === "overheats")).toBe(false);
  });
});

describe("Тепловые банки и Накопитель", () => {
  it("банки на оружии; сгоревший — нет", () => {
    const a = actorWith(mod({ burnoutHeatsink: true }, { name: "Б" }), mod({ delayerHeatsink: true }, { name: "О", spent: true }), mod({}, { name: "Пусто" }));
    expect(heatsinkMods(a, gun).map(m => m.name)).toEqual(["Б"]);
  });
  it("раскалено до Раунда срока включительно и только в том же бою", () => {
    const flag = { combatId: "c1", untilRound: 4 };
    expect(weaponHot(flag, { id: "c1", round: 4 })).toBe(true);
    expect(weaponHot(flag, { id: "c1", round: 5 })).toBe(false);
    expect(weaponHot(flag, { id: "c2", round: 1 })).toBe(false);
    expect(weaponHot(null, { id: "c1", round: 1 })).toBe(false);
  });
  it("Накопитель взрывается через 2 Раунда без выстрела", () => {
    const flag = { combatId: "c1", round: 3 };
    expect(capacitorExpired(flag, { id: "c1", round: 3 + CAPACITOR_ROUNDS - 1 })).toBe(false);
    expect(capacitorExpired(flag, { id: "c1", round: 3 + CAPACITOR_ROUNDS })).toBe(true);
  });
});

describe("Пак: моды И-11 размечены", () => {
  const docs = allPackDocuments("weapon-mods");
  const by = start => docs.find(d => d.doc.name?.startsWith(start))?.doc;
  it("поля механики", () => {
    expect(by("Burnout Heat Sink /").system.effects.burnoutHeatsink).toBe(true);
    expect(by("Critical Accumulator /").system.effects.criticalCapacitor).toBe(true);
    expect(by("Delaying Heat Sink /").system.effects.delayerHeatsink).toBe(true);
    expect(by("Riza-Pattern Reactor /").system.effects).toMatchObject({ maximalNoRecharge: true, removeProps: ["overheats"] });
    // Настройка Мощности — переключатель в окне атаки (rules/power-setting.mjs), мод не включаемый.
    expect(by("Power Tuning /").system.activatable).toBeFalsy();
    expect(by("Pattern: Riza /").system.effects.rizaTuning).toBe(true);
  });
});
