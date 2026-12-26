// Оценка, обследование и добыча (Книга Пустоты v4, гл. VIII, V5-16).
import { describe, it, expect } from "vitest";
import { abundanceLevel, extractionMod, extractionDay, depleteAbundance, SURVEY_TESTS } from "../../module/rules/ship-survey.mjs";

describe("разведка и добыча", () => {
  it("уровни Изобилия по Таблице Изобилия ресурсов", () => {
    expect([15, 16, 65, 85, 98, 99, 0].map(v => abundanceLevel(v).label))
      .toEqual(["Минимальное", "Ограниченное", "Обширное", "Значительное", "Крупное", "Изобильное", "Исчерпан"]);
  });
  it("модификатор теста добычи", () => {
    expect([extractionMod(10), extractionMod(30), extractionMod(70), extractionMod(90), extractionMod(0)]).toEqual([-20, -10, 0, 10, null]);
  });
  it("сутки добычи: Грузов по Успехам; истощение −1d5 за Груз", () => {
    expect(extractionDay(50, { success: true, degrees: 3 })).toEqual({ cargo: 3, exhausted: false });
    expect(extractionDay(50, { success: false, degrees: 2 }).cargo).toBe(0);
    expect(extractionDay(0, { success: true, degrees: 3 })).toEqual({ cargo: 0, exhausted: true });
    expect([depleteAbundance(20, [3, 5, 4]), depleteAbundance(5, [4, 4])]).toEqual([8, 0]);
  });
  it("тесты разведки: аномалия издалека −10", () => {
    expect([SURVEY_TESTS.systemScan.mod, SURVEY_TESTS.anomalyRemote.mod]).toEqual([0, -10]);
  });
});
