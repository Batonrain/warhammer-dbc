// test/rules/tech-zone-weapons.test.mjs — оружие в шаблоне Техночуда (пачка Ж).
import { describe, it, expect } from "vitest";
import { techZoneWeaponShift, shiftedJamAt, techZoneWeaponRules } from "../../module/rules/tech-zone-weapons.mjs";
import { critModsFromRules } from "../../module/rules/resolve-test.mjs";
import { criticalOutcome } from "../../module/rules/roll-outcome.mjs";

const NS = "warhammer-dbc";
const mark = (crit, jam) => ({ flags: { [NS]: { techZoneWeapon: { crit, jam } } } });

describe("оружие в шаблоне Техночуда", () => {
  it("сдвиг складывается по копиям на акторе", () => {
    expect(techZoneWeaponShift({ items: [mark(5, 10), {}] })).toEqual({ crit: 5, jam: 10, quell: false });
  });
  it("Смазка: клин 96 → 100 (потолок), 91 → 100; Заклинивание: 96 → 76; не клинящее — не клинит", () => {
    expect(shiftedJamAt(96, 10)).toBe(100);
    expect(shiftedJamAt(91, 10)).toBe(100);
    expect(shiftedJamAt(96, -20)).toBe(76);
    expect(shiftedJamAt(null, -20)).toBe(null);
  });
  it("Смазка: Крит. Провал только на 100; Заклинивание: с 76", () => {
    const lube = critModsFromRules(techZoneWeaponRules({ items: [mark(5, 10)] }, { kind: "attack" }), { kind: "attack" });
    expect(criticalOutcome(99, lube).failure).toBe(false);
    expect(criticalOutcome(100, lube).failure).toBe(true);
    const jam = critModsFromRules(techZoneWeaponRules({ items: [mark(-20, -20)] }, { kind: "attack" }), { kind: "attack" });
    expect(criticalOutcome(76, jam).failure).toBe(true);
    expect(criticalOutcome(75, jam).failure).toBe(false);
  });
  it("вне атаки и без шаблона — правил нет", () => {
    expect(techZoneWeaponRules({ items: [mark(5, 10)] }, { kind: "skill" })).toEqual([]);
    expect(techZoneWeaponRules({ items: [] }, { kind: "attack" })).toEqual([]);
  });
});

import { quelledWeapons, isQuellable } from "../../module/rules/tech-zone-weapons.mjs";
describe("Усмирение Анимуса", () => {
  const w = (cls, extra = {}) => ({ type: "weapon", system: { weaponClass: cls, weaponProps: [], ...extra } });
  it("глушит стрелковое, кроме метательного, рукопашного, примитивного и уже заклинившего", () => {
    expect(["basic", "pistol", "heavy", "launcher"].every(c => isQuellable(w(c)))).toBe(true);
    expect(isQuellable(w("thrown"))).toBe(false);
    expect(isQuellable(w("melee"))).toBe(false);
    expect(isQuellable(w("basic", { weaponProps: [{ key: "primitive" }] }))).toBe(false);
    expect(quelledWeapons({ items: [w("basic"), w("basic", { jammed: true })] })).toHaveLength(1);
  });
  it("метка quell складывается из копий", () => {
    expect(techZoneWeaponShift({ items: [{ flags: { "warhammer-dbc": { techZoneWeapon: { crit: 0, jam: 0, quell: true } } } }] }).quell).toBe(true);
    expect(techZoneWeaponShift({ items: [] }).quell).toBe(false);
  });
});
