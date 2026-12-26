// Шаг 5 «Выход из варпа», Быстрый способ (Книга Пустоты v4, гл. IX).
import { describe, it, expect } from "vitest";
import { omenAccuracy, exitNeedsTest, exitStep } from "../../module/rules/warp-exit.mjs";

describe("выход из варпа", () => {
  it("точность по Чтению знамений: Успех или 1 — Точный, 2–3 — слегка, 4–5 — значительно", () => {
    expect([omenAccuracy(true), omenAccuracy(false, 1), omenAccuracy(false, 3), omenAccuracy(false, 4)])
      .toEqual(["exact", "exact", "slight", "significant"]);
  });
  it("тест −20: Точный — только без Маяка, отклонившийся — только с Маяком", () => {
    expect([exitNeedsTest("exact", true), exitNeedsTest("exact", false), exitNeedsTest("slight", true), exitNeedsTest("significant", false)])
      .toEqual([false, true, true, false]);
  });
  it("ступени: значительно → слегка → точный; Провалы дают бросок +0 или +40", () => {
    expect(exitStep("exact", null)).toEqual({ exit: "exact", next: null, rollMod: 0 });
    expect(exitStep("exact", false).rollMod).toBe(40);
    expect(exitStep("slight", true).exit).toBe("exact");
    expect(exitStep("slight", null)).toEqual({ exit: "inaccurate", next: null, rollMod: 0 });
    expect(exitStep("significant", true)).toEqual({ exit: null, next: "slight", rollMod: 0 });
    expect(exitStep("significant", null).rollMod).toBe(40);
  });
});
