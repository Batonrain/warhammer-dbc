import { describe, it, expect } from "vitest";
import { maneuverTest, maneuverThreshold, helmOfficerRank } from "../../module/rules/ship-maneuver-roll.mjs";
import { SHIP_MANEUVERS } from "../../module/constants/ship-combat.mjs";

describe("броски Манёвров", () => {
  it("модификатор из строки справочника", () => {
    expect(maneuverTest("Operate (Voidship)(I) + MN −20").mod).toBe(-20);
    expect(maneuverTest("Operate (Voidship)(I) + MN +20").mod).toBe(20);
    expect(maneuverTest("Operate (Voidship)(I) + MN +0").mod).toBe(0);
    expect(maneuverTest("—").roll).toBe(false);
  });
  it("гранд-крейсер и линкор берут свой модификатор", () => {
    const t = "Operate (Voidship)(I) + MN −20 (гранд-крейсер и линкор −30)";
    expect(maneuverTest(t, "cruiser").mod).toBe(-20);
    expect(maneuverTest(t, "battleship").mod).toBe(-30);
  });
  it("встречный помечен", () => {
    expect(maneuverTest("Operate (Voidship)(I) + MN +0 vs Scrutiny(P) + DT").opposed).toBe(true);
  });
  it("у каждого Манёвра, кроме «По умолчанию», есть бросок", () => {
    const noRoll = SHIP_MANEUVERS.filter(m => !maneuverTest(m.test).roll).map(m => m.name);
    expect(noRoll).toEqual(["По умолчанию"]);
  });
  it("порог и рулевой", () => {
    expect(maneuverThreshold(45, 15, -20, 5)).toBe(45);
    expect(helmOfficerRank("Рулевой")).toBeGreaterThan(helmOfficerRank("Старпом"));
    expect(helmOfficerRank("Старпом")).toBeGreaterThan(helmOfficerRank("Капитан"));
    expect(helmOfficerRank("Навигатор")).toBe(0);
  });
});
