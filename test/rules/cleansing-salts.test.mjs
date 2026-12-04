// Очищающие Соли (core стр. 261) — rules/cleansing-salts.mjs.
import { describe, it, expect } from "vitest";
import { saltsDice, saltsFormulas, saltsEscapeMod, saltsGrantsWard, saltsWardedCorruption, saltsWardEnds, SALTS_CHARS } from "../../module/rules/cleansing-salts.mjs";

describe("Очищающие Соли", () => {
  it("½Cor.b окр. вверх", () => {
    expect(saltsDice(0)).toBe(0);
    expect(saltsDice(3)).toBe(2);
    expect(saltsDice(4)).toBe(2);
  });
  it("формулы: полная и прерванная", () => {
    expect(saltsFormulas(3)).toEqual({ corruption: "2d5", damage: "2d10" });
    expect(saltsFormulas(3, { interrupted: true })).toEqual({ corruption: "", damage: "2d5" });
    expect(saltsFormulas(0)).toEqual({ corruption: "", damage: "" });
  });
  it("тест с Cor 50: W−(Cor−50)", () => {
    expect(saltsEscapeMod(49)).toBe(null);
    expect(saltsEscapeMod(50) === 0).toBe(true);
    expect(saltsEscapeMod(63)).toBe(-13);
  });
  it("защита Cor 0–19: Порча вдвое вниз, неделю, до Cor 20", () => {
    expect(saltsGrantsWard(19)).toBe(true);
    expect(saltsGrantsWard(20)).toBe(false);
    expect(saltsWardedCorruption(10, 15, 1000, 500)).toBe(12);
    expect(saltsWardedCorruption(10, 11, 1000, 500)).toBe(10);
    expect(saltsWardedCorruption(10, 15, 1000, 2000)).toBe(15);
    expect(saltsWardedCorruption(20, 25, 1000, 500)).toBe(25);
    expect(saltsWardedCorruption(10, 8, 1000, 500)).toBe(8);
  });
  it("девять Характеристик без Бесчестия", () => {
    expect(SALTS_CHARS).toHaveLength(9);
    expect(SALTS_CHARS).not.toContain("inf");
  });
});

describe("Очищающие Соли: конец защиты", () => {
  it("Cor 20+ — защита кончается насовсем", () => {
    expect(saltsWardEnds(18, 19)).toBe(false);
    expect(saltsWardEnds(18, 20)).toBe(true);
    expect(saltsWardEnds(22, 10)).toBe(true);
  });
});
