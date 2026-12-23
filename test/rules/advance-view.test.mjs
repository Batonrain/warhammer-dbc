// test/rules/advance-view.test.mjs
import { describe, it, expect } from "vitest";
import { advanceTrack, nextStep, xpBar } from "../../module/rules/advance-view.mjs";

const cum = steps => n => steps.slice(0, n).reduce((a, b) => a + b, 0);

describe("точки шагов", () => {
  it("выданный шаг золотой, вернуть можно только последний купленный", () => {
    expect(advanceTrack(3, 1, 5)).toEqual([
      { on: true, gift: true, undo: false }, { on: true, gift: false, undo: false },
      { on: true, gift: false, undo: true }, { on: false, gift: false, undo: false }, { on: false, gift: false, undo: false }
    ]);
  });
  it("выданное кнопкой возврата не снять", () => {
    expect(advanceTrack(2, 2, 4).some(p => p.undo)).toBe(false);
  });
});

describe("цена следующего шага", () => {
  const costOf = cum([100, 250, 500]);
  it("стоит разницу с уже заплаченным", () => {
    expect(nextStep({ level: 1, max: 3, paid: 100, xp: 300, costOf })).toEqual({ maxed: false, cant: false, price: 250, short: 0, refund: 100 });
  });
  it("не хватает опыта: видно, сколько", () => {
    expect(nextStep({ level: 2, max: 3, paid: 350, xp: 120, costOf })).toMatchObject({ cant: true, price: 500, short: 380 });
  });
  it("вписанная руками сумма засчитывается так же, как её засчитает покупка", () => {
    expect(nextStep({ level: 1, max: 3, paid: 60, xp: 1000, costOf })).toMatchObject({ price: 290, refund: 60 });
  });
  it("запас от курсов Обучения уменьшает цену", () => {
    expect(nextStep({ level: 0, max: 3, paid: 0, xp: 60, costOf, discountOf: s => Math.min(40, s) })).toMatchObject({ price: 60, cant: false });
  });
  it("последний шаг взят: покупать нечего, вернуть можно", () => {
    expect(nextStep({ level: 3, max: 3, paid: 850, xp: 0, costOf })).toEqual({ maxed: true, cant: false, price: 0, short: 0, refund: 500 });
  });
});

describe("полоса опыта", () => {
  it("пустых статей нет, перерасход не даёт отрицательной ширины", () => {
    const bar = xpBar({ total: 1000, current: -50, spentChar: 600, spentTalents: 450, spentOther: 0 });
    expect(bar.segments.map(s => s.key)).toEqual(["char", "talent"]);
    expect(bar).toMatchObject({ free: -50, freeShare: 0, other: 0 });
  });
});
