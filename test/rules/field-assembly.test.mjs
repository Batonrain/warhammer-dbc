// test/rules/field-assembly.test.mjs
//
// Field Assembly / Полевая Сборка (core стр. 84): за полное действие пересобрать пистолет, винтовку или длинную
// винтовку — штык, прицел. Обычная установка — тест Tech-Use, поэтому в бою без Таланта замена закрыта.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  fieldSwapMod, fieldSwapHost, fieldAssemblyVerdict, hasFieldAssembly, FIELD_ASSEMBLY_FLAG
} from "../../module/rules/field-assembly.mjs";

const mod = (name, modGroup) => ({ type: "weaponMod", name, system: { modGroup } });
const gun = (weaponClass, flag = null) => ({ type: "weapon", name: "Лазган", system: { weaponClass },
  flags: { "warhammer-dbc": flag ? { [FIELD_ASSEMBLY_FLAG]: flag } : {} } });
const sight = mod("Optical Sight / Оптический Прицел", "sights");
const turn = { combatId: "c1", round: 2, turn: 3 };

describe("Полевая Сборка", () => {
  it("штык и прицел — да; приклад, глушитель — нет", () => {
    expect(fieldSwapMod(sight)).toBe(true);
    expect(fieldSwapMod(mod("Saw Bayonet / Пилоштык", "melee"))).toBe(true);
    expect(fieldSwapMod(mod("Shock Stock / Шоковый Приклад", "melee"))).toBe(false);
    expect(fieldSwapMod(mod("Silencer / Глушитель", "other"))).toBe(false);
    // Комби-подствольник (тот же Талант, стр. 84): мод Комби встраивает его кнопкой «Встроить».
    expect(fieldSwapMod({ type: "weaponMod", name: "Combi / Комби", system: { modGroup: "flexibility", effects: { integratesWeapon: "combi" } } })).toBe(true);
    expect(fieldSwapMod(mod("Combi / Комби", "flexibility"))).toBe(false);
  });

  it("пистолет и ручное — да; тяжёлое — нет", () => {
    expect(fieldSwapHost(gun("pistol"))).toBe(true);
    expect(fieldSwapHost(gun("basic"))).toBe(true);
    expect(fieldSwapHost(gun("heavy"))).toBe(false);
  });

  it("Талант по имени", () => {
    expect(hasFieldAssembly({ items: [{ type: "talent", name: "Field Assembly / Полевая Сборка" }] })).toBe(true);
    expect(hasFieldAssembly({ items: [] })).toBe(false);
  });

  it("вне боя и не те предметы — шлюз не вмешивается", () => {
    expect(fieldAssemblyVerdict({ inCombat: false, hasTalent: false, mod: sight, host: gun("basic") }).applies).toBe(false);
    expect(fieldAssemblyVerdict({ inCombat: true, hasTalent: false, mod: sight, host: gun("heavy") }).applies).toBe(false);
  });

  it("в бою без Таланта — отказ, с Талантом — 2 ОД, повтор в тот же Ход бесплатно", () => {
    const no = fieldAssemblyVerdict({ inCombat: true, hasTalent: false, mod: sight, host: gun("basic"), turn });
    expect(no).toMatchObject({ applies: true, allowed: false });
    expect(no.reason).toContain("прицел");
    expect(fieldAssemblyVerdict({ inCombat: true, hasTalent: true, mod: sight, host: gun("basic"), turn }))
      .toEqual({ applies: true, allowed: true, cost: 2 });
    expect(fieldAssemblyVerdict({ inCombat: true, hasTalent: true, mod: sight, host: gun("basic", turn), turn }).cost).toBe(0);
    expect(fieldAssemblyVerdict({ inCombat: true, hasTalent: true, mod: sight, host: gun("basic", { ...turn, turn: 4 }), turn }).cost).toBe(2);
  });
});
