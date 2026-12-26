// Реквизиция, Обслуживание, постройка (Книга Пустоты v4, гл. VIII, V5-18…V5-20).
import { describe, it, expect } from "vitest";
import { nodeRequisitionCategory, NODE_REQUISITION_MODS, installWeeks, upkeepTestMod, bankRarityMultiplier, hullBuildBank,
  nodeBuildBank, yardMonthlySuccesses, workerSkillSuccesses, buildMonths, leaderTestMod, materialsBonus,
  BUILD_CIRCUMSTANCES, buildCircumstance } from "../../module/rules/ship-shipyard.mjs";
import { SHIP_HISTORIES } from "../../module/rules/ship-quirks.mjs";

describe("реквизиция и обслуживание", () => {
  it("категории и сроки установки узлов", () => {
    expect(["weapon", "augur", "drive", "bridge"].map(k => NODE_REQUISITION_MODS[nodeRequisitionCategory(k)])).toEqual([-30, -20, -10, 0]);
    expect([installWeeks(0), installWeeks(-1), installWeeks(3)]).toEqual([2, 2, 5]);
  });
  it("тест Обслуживания: корпус + верфь + один штраф за чужую/древнюю технологию", () => {
    expect(upkeepTestMod({ shipType: "transport", spc: 30, yard: "civilised" })).toBe(40);
    expect(upkeepTestMod({ shipType: "grandCruiser", yard: "shipyard", xenotech: true, archeotech: true })).toBe(-20);
    expect(upkeepTestMod({ shipType: "cruiser", yard: "backwater", archeotech: true })).toBe(-30);
  });
});

describe("постройка и изготовление", () => {
  it("Банк корпуса: (SPC+SP) × Редкость × Качество; Easy to Repair до −25 %", () => {
    expect([bankRarityMultiplier(-3), bankRarityMultiplier(0), bankRarityMultiplier(4), bankRarityMultiplier(9)]).toEqual([7.5, 10, 30, 40]);
    expect(hullBuildBank({ spc: 40, sp: 20, rarity: 2 })).toBe(900);
    expect(hullBuildBank({ spc: 40, sp: 20, rarity: 2, quality: "good", easyToRepair: 7 })).toBe(1350);
    expect(hullBuildBank({ spc: 40, sp: 20, rarity: 2, origin: "archeotech", quality: "poor" })).toBe(900);
  });
  it("Банк узла: (SPC+SP+1) × Редкость + 10 за Провал реквизиции", () => {
    expect(nodeBuildBank({ spc: 2, sp: 1, rarity: 1, failures: 2 })).toBe(70);
  });
  it("Успехи верфи в месяц и срок", () => {
    expect([workerSkillSuccesses(15), workerSkillSuccesses(40), workerSkillSuccesses(70)]).toEqual([10, 20, 30]);
    expect(yardMonthlySuccesses({ yard: "major", crew: "double", skill: 55, difficulty: -20 })).toBe(40);
    expect(yardMonthlySuccesses({ yard: "basic", crew: "half", skill: 10, difficulty: -30 })).toBe(10);
    expect(yardMonthlySuccesses({ yard: "good", skill: 40, rush: true })).toBe(45);
    expect(buildMonths(900, 40)).toBe(23);
  });
  it("тест руководителя и Материалы", () => {
    expect(leaderTestMod({ yard: "major", quality: "best", rush: true, rarityMod: -10 })).toBe(-20);
    expect([materialsBonus(-2), materialsBonus(1), materialsBonus(3)]).toEqual([5, 10, 20]);
  });
  it("Обстоятельства постройки ссылаются на существующие Предыстории", () => {
    const keys = new Set(SHIP_HISTORIES.map(h => h.key));
    for (const c of BUILD_CIRCUMSTANCES) if (c.history) expect(keys.has(c.history), c.name).toBe(true);
    expect([buildCircumstance(1).history, buildCircumstance(10).history]).toEqual([null, "deathCult"]);
  });
});
