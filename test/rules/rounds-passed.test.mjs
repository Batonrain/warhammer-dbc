// QA 07.12: поле ЭМИ (core стр. 168, «каждый Ход затухает на 2») теряло ступень на «Начать бой» (Раунд 0 → 1).
import { describe, it, expect } from "vitest";
import { roundsPassed } from "../../module/rules/rounds-passed.mjs";

describe("roundsPassed: сколько Раундов прожито правкой боя", () => {
  it("начало боя 0 → 1 — ни одного", () => {
    expect(roundsPassed({ previous: { round: 0 } }, { round: 1 })).toBe(0);
  });
  it("обычная смена 1 → 2 — один; прыжок 2 → 5 — три", () => {
    expect(roundsPassed({ previous: { round: 1 } }, { round: 2 })).toBe(1);
    expect(roundsPassed({ previous: { round: 2 } }, { round: 5 })).toBe(3);
  });
  it("прыжок со старта 0 → 3 — два (Раунды 1 и 2 прожиты)", () => {
    expect(roundsPassed({ previous: { round: 0 } }, { round: 3 })).toBe(2);
  });
  it("откат назад и правка без Раунда — ноль", () => {
    expect(roundsPassed({ previous: { round: 3 } }, { round: 2 })).toBe(0);
    expect(roundsPassed({ previous: { round: 3 } }, {})).toBe(0);
  });
});
