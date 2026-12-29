// test/sheets/stance-counters.test.mjs
// Счётчики стойки (Сергей 26.12, М1Б): Трофеи, Руны, Жажда, Месть — ромбы при запасе
// до 10, полоса при большем; −/+ держит значение в 0…максимум.
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { counterView } from "../../module/sheets/character-context.mjs";
import { counterStepValue } from "../../module/sheets/tabs/slate.mjs";

describe("counterView", () => {
  it("до 10 — ромбы, закрашено по значению", () => {
    expect(counterView(3, 5).pips.map(p => p.on)).toEqual([true, true, true, false, false]);
  });
  it("больше 10 — полоса в процентах", () => {
    expect(counterView(14, 23)).toEqual({ bar: true, pct: 61 });
  });
  it("без максимума — ничего не рисуем", () => {
    expect(counterView(4, 0)).toEqual({});
  });
});

describe("counterStepValue", () => {
  it("не выше максимума и не ниже нуля", () => {
    expect(counterStepValue(5, 1, "5")).toBe(5);
    expect(counterStepValue(0, -1, "5")).toBe(0);
    expect(counterStepValue(2, 1, "5")).toBe(3);
  });
  it("пустой максимум — без потолка (пул без предела)", () => {
    expect(counterStepValue(40, 1, "")).toBe(41);
  });
});
