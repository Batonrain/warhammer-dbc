// test/rules/psy-resist-opposed.test.mjs
//
// Сопротивление психосиле — ВСТРЕЧНЫЙ тест (книга стр. 25 и 289, core-5 п.1):
// «тот, у кого больше Успехов (или меньше Провалов, если оба провалили),
// побеждает с количеством Успехов, равным разнице». Раньше цель кидала свой
// тест в одиночку, Успехи псайкера в сравнение не попадали.

import { describe, it, expect } from "vitest";
import { psyResistSide, psyResistDataset, psyResistOutcome } from "../../module/rules/psy-resist.mjs";
import { resolveOpposed } from "../../module/rules/test-kind.mjs";

describe("сторона псайкера едет в кнопке сопротивления", () => {
  it("data-атрибуты → сторона встречного теста", () => {
    const attrs = psyResistDataset({ deg: 4, success: true, threshold: 55, unnatural: false });
    expect(attrs).toContain('data-caster-deg="4"');
    expect(attrs).toContain('data-caster-threshold="55"');
    expect(psyResistSide({ casterDeg: "4", casterThreshold: "55", casterUnnatural: "" }))
      .toEqual({ deg: 4, success: true, threshold: 55, unnatural: false, roll: null });
  });
  it("выпавшее число псайкера едет в кнопке (было «бросок undefined»)", () => {
    const attrs = psyResistDataset({ deg: 2, threshold: 55, roll: 37 });
    expect(attrs).toContain('data-caster-roll="37"');
    expect(psyResistSide({ casterDeg: "2", casterThreshold: "55", casterRoll: "37" }).roll).toBe(37);
  });
  it("старые карточки без Успехов — null (тест как раньше, одиночный)", () => {
    expect(psyResistSide({})).toBeNull();
  });
});

describe("исход по приёмочному листу Аудита", () => {
  const caster = { deg: 4, success: true, threshold: 55 };
  it("псайкер 4 Успеха, цель 1 → псайкер побеждает с 3", () => {
    const r = resolveOpposed(caster, { deg: 1, success: true, threshold: 40 });
    expect(r).toEqual({ winner: "mine", margin: 3 });
    expect(psyResistOutcome(r)).toMatchObject({ casterWins: true, margin: 3 });
  });
  it("равенство Успехов — выше Порог побеждает", () => {
    expect(resolveOpposed(caster, { deg: 4, success: true, threshold: 60 }).winner).toBe("theirs");
    expect(psyResistOutcome({ winner: "theirs", margin: 1 })).toMatchObject({ casterWins: false });
  });
});
