// test/rules/poison-resist.test.mjs
//
// Спасбросок цели против яда-препарата (wdbc-x1nz.4, книга «Яды»): чистая
// арифметика модификатора Качества и слагаемого теста. Без Foundry.

import { describe, it, expect } from "vitest";
import { poisonQualityTestMod, poisonResistPart } from "../../module/rules/poison-resist.mjs";

describe("poisonQualityTestMod", () => {
  it("книжная таблица: Poor +10, Common 0, Good −10, Best −20", () => {
    expect(poisonQualityTestMod("poor")).toBe(10);
    expect(poisonQualityTestMod("common")).toBe(0);
    expect(poisonQualityTestMod("good")).toBe(-10);
    expect(poisonQualityTestMod("best")).toBe(-20);
  });

  it("неизвестное/пустое Качество — нормализуется к common (0)", () => {
    expect(poisonQualityTestMod(undefined)).toBe(0);
    expect(poisonQualityTestMod("")).toBe(0);
    expect(poisonQualityTestMod("artisan")).toBe(0); // друкхарийского уровня у ядов не бывает — common
  });
});

describe("poisonResistPart", () => {
  it("по умолчанию — характеристика T, мод из poisonTestMod + Качество", () => {
    expect(poisonResistPart({ poisonTestMod: 5, quality: "good" }))
      .toEqual({ charKey: "t", mod: 5 - 10 });
  });

  it("характеристика берётся с предмета (poisonTestChar)", () => {
    expect(poisonResistPart({ poisonTestChar: "ws", poisonTestMod: 0, quality: "common" }))
      .toEqual({ charKey: "ws", mod: 0 });
  });

  it("Poor.Q облегчает тест цели: +10 к модификатору", () => {
    expect(poisonResistPart({ poisonTestMod: -10, quality: "poor" }))
      .toEqual({ charKey: "t", mod: 0 });
  });

  it("нет system вовсе — не падает, мод 0, характеристика t", () => {
    expect(poisonResistPart(undefined)).toEqual({ charKey: "t", mod: 0 });
  });
});

// М4А (Сергей 26.12): у Душащего Газа и Смертельного Яда Качество задаёт Toxic (стр. 285) —
// штраф −10 за единицу Toxic, общая таблица Качества сверху не добавляется.
describe("Качество через Toxic", () => {
  const gas = { name: "Choking Gas / Душащий Газ" }, venom = { name: "Deadly Venom / Смертельный Яд" };
  it("Душащий Газ: −10 / −20 / −30", () => {
    expect(poisonResistPart({ poisonTestMod: 0, quality: "common" }, gas).mod).toBe(-10);
    expect(poisonResistPart({ poisonTestMod: 0, quality: "good" }, gas).mod).toBe(-20);
    expect(poisonResistPart({ poisonTestMod: 0, quality: "best" }, gas).mod).toBe(-30);
  });
  it("Смертельный Яд: Poor — Toxic (0), без штрафа", () => {
    expect(poisonResistPart({ poisonTestMod: 0, quality: "poor" }, venom).mod).toBe(0);
    expect(poisonResistPart({ poisonTestMod: 0, quality: "best" }, venom).mod).toBe(-30);
  });
  it("прочие яды — по общей таблице, как раньше", () => {
    expect(poisonResistPart({ poisonTestMod: -10, quality: "good" }, { name: "Deadly Poison / Смертельная Отрава" }).mod).toBe(-20);
  });
});
