// Перемещение внутри системы (Книга Пустоты v4, гл. VIII, V5-13).
import { describe, it, expect } from "vitest";
import { auToVl, starPointDiff, rangeVl, travelDays, hdwLoadMod, plottedCourseDays, leadCourseMod,
  hardTransitBonus, travelPlasma, encounterRolls, silentTravelDays, detectionMod, alignCourseBonus,
  pursuitSuccessesNeeded, voxDelay, dangerZoneDays } from "../../module/rules/ship-travel.mjs";

describe("путь внутри системы", () => {
  it("а.е. → VL и разница румбов по кругу", () => {
    expect([auToVl(1), auToVl(25), auToVl(100)]).toEqual([10, 50, 100]);
    expect([starPointDiff(2, 9), starPointDiff(1, 6), starPointDiff(3, 3)]).toEqual([3, 5, 0]);
  });
  it("Таблица Дальности: пары зон в любом порядке, край системы, луна", () => {
    expect(rangeVl("cauldron", "biosphere", 3)).toBe(11);
    expect(rangeVl("biosphere", "cauldron", 3)).toBe(11);
    expect(rangeVl("outerFar", "outerFar", 5)).toBe(65);
    expect(rangeVl("edge", "biosphere", 0, { star: "strong" })).toBe(100);
    expect(rangeVl("outerFar", "edge", 0, { star: "weak" })).toBe(40);
    expect(rangeVl("moon", "biosphere")).toBe(0.5);
  });
  it("сутки: ⌈VL/HDW⌉, не меньше суток; луна — в часах", () => {
    expect(travelDays(11, 6)).toEqual({ days: 2, hours: 0 });
    expect(travelDays(3, 8)).toEqual({ days: 1, hours: 0 });
    expect(travelDays(0.5, 6)).toEqual({ days: 0, hours: 2 });
  });
  it("Таблица Загрузки", () => {
    expect([hdwLoadMod(10, 100), hdwLoadMod(50, 100), hdwLoadMod(80, 100), hdwLoadMod(120, 100)]).toEqual([1, 0, -1, -2]);
  });
  it("прокладка курса и упреждение", () => {
    expect(plottedCourseDays(12, { success: true, degrees: 8 })).toBe(9);    // −4 → не больше ¼ = 3
    expect(plottedCourseDays(12, { success: false, degrees: 3 })).toBe(13);
    expect(plottedCourseDays(3, { success: true, degrees: 9 })).toBe(3);
    expect(leadCourseMod(15, "cauldron")).toEqual({ shift: 2, mod: -10 });
    expect(leadCourseMod(10, "biosphere")).toEqual({ shift: 0, mod: 10 });
  });
  it("Перегон, плазма, встречи, Тихий ход", () => {
    expect(hardTransitBonus(7, { success: true, degrees: 5 })).toEqual({ bonus: 3, engineFailure: false });
    expect(hardTransitBonus(4, { success: true, degrees: 5 })).toEqual({ bonus: 2, engineFailure: false });
    expect(hardTransitBonus(7, { success: false, degrees: 3 }).engineFailure).toBe(true);
    expect(travelPlasma(20, { hardTransit: true, heavy: true })).toBe(60);
    expect([encounterRolls(12), encounterRolls(3, true), encounterRolls(3)]).toEqual([{ rolls: 2, triggerAt: 10 }, { rolls: 1, triggerAt: 9 }, { rolls: 0, triggerAt: 10 }]);
    expect(silentTravelDays(5)).toBe(8);
  });
  it("обнаружение, перехват, погоня, вокс, опасные зоны", () => {
    expect(detectionMod({ zoneA: "biosphere", zoneB: "outerFar", diff: 4, nozzle: true })).toBe(-20);
    expect(detectionMod({ behindBody: true })).toBeNull();
    expect([alignCourseBonus(9, 4), alignCourseBonus(4, 9)]).toEqual([20, 0]);
    expect(pursuitSuccessesNeeded("raider", { hdwDiff: 3 })).toBe(5);
    expect(pursuitSuccessesNeeded("cruiser", { pcsFleeing: true, phenomena: true, hdwDiff: 2 })).toBe(7);
    expect([voxDelay(30), voxDelay(52)]).toEqual(["1 час", "3 часа"]);
    expect([dangerZoneDays(7, "inside"), dangerZoneDays(7, "endpoint"), dangerZoneDays(7, "graze")]).toEqual([7, 4, 1]);
  });
});
