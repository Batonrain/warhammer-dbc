// Цепной Выстрел (Черта Моритата, 595-r5): BS.b Одиночных Выстрелов из пистолета за Очко Бесчестия.
import { describe, it, expect } from "vitest";
import { chainShotStart, chainShotBlockReason, chainShotAfterShot, chainShotReliabilityPenalty,
  chainShotCooldownReason, chainShotEligible } from "../../module/rules/moritat-talents.mjs";

const st = () => chainShotStart(null, { weaponIds: ["p1", "p2", "p3"], bsBonus: 4, combatId: "c", round: 3 });

describe("Цепной Выстрел", () => {
  it("по BS.b выстрелов на оружие, не больше двух оружий", () => {
    expect(st().shots).toEqual({ p1: 4, p2: 4 });
    expect(chainShotBlockReason(st(), "p1", "c:3")).toBe("");
    expect(chainShotBlockReason(st(), "p3", "c:3")).toMatch(/не в цепочке/);
    expect(chainShotBlockReason(st(), "p1", "c:4")).toMatch(/не активирован/);
  });
  it("попадание — −1 выстрел; промах или клин — цепочка этого оружия оборвана, другого — нет", () => {
    const a = chainShotAfterShot(st(), "p1", { stop: false });
    expect(a.shots).toEqual({ p1: 3, p2: 4 });
    const b = chainShotAfterShot(a, "p1", { stop: true });
    expect(chainShotBlockReason(b, "p1", "c:3")).toMatch(/окончена/);
    expect(chainShotBlockReason(b, "p2", "c:3")).toBe("");
  });
  it("Надёжность −1 только в Раунд цепочки и только у её оружия", () => {
    expect(chainShotReliabilityPenalty(st(), "p1", "c:3")).toBe(1);
    expect(chainShotReliabilityPenalty(st(), "p1", "c:4")).toBe(0);
    expect(chainShotReliabilityPenalty(st(), "p9", "c:3")).toBe(0);
  });
  it("остывание: обычной атакой нельзя в Раунд цепочки и следующий; выстрелы цепочки — можно", () => {
    expect(chainShotCooldownReason(st(), "p1", { combatId: "c", round: 3 })).toMatch(/остывает/);
    expect(chainShotCooldownReason(st(), "p1", { combatId: "c", round: 3, chainShot: true })).toBe("");
    expect(chainShotCooldownReason(st(), "p1", { combatId: "c", round: 4 })).toMatch(/остывает/);
    expect(chainShotCooldownReason(st(), "p1", { combatId: "c", round: 5 })).toBe("");
    expect(chainShotCooldownReason(st(), "p1", { combatId: "other", round: 4 })).toBe("");
  });
  it("годится экипированный пистолет или оружие на ленте", () => {
    expect(chainShotEligible({ type: "weapon", system: { equipped: true, weaponClass: "pistol" } })).toBe(true);
    expect(chainShotEligible({ type: "weapon", system: { equipped: true, weaponClass: "basic" } })).toBe(false);
    expect(chainShotEligible({ type: "weapon", system: { equipped: true, weaponClass: "basic" }, getFlag: () => true })).toBe(true);
    expect(chainShotEligible({ type: "weapon", system: { equipped: false, weaponClass: "pistol" } })).toBe(false);
  });
});
