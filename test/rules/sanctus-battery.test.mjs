// Санктус Батарея (core-7 п.6, стр. 380): +5×I.b к тестам Компенсатора,
// −10 за каждый предыдущий тест Компенсатора в тот же Ход.
import { describe, it, expect } from "vitest";
import {
  sanctusBatteryBonus, compensatorTestsThisTurn, compensatorTestMark, compensatorTurnStamp,
  hasSanctusBattery, COMPENSATOR_TESTS_FLAG
} from "../../module/rules/sanctus-battery.mjs";

const battery = (sustained = true) => ({ type: "techPower", name: "Sanctus Battery / Санктус Батарея", system: { sustained } });
const actor = ({ ib = 4, items = [battery()], mark } = {}) => ({
  system: { characteristics: { int: { total: ib * 10, bonus: ib } } },
  items,
  flags: mark ? { "warhammer-dbc": { [COMPENSATOR_TESTS_FLAG]: mark } } : {}
});
const inCombat = { combatId: "C1", round: 2, turn: 1 };

describe("Санктус Батарея", () => {
  it("первый тест Хода — +5×I.b", () => {
    expect(sanctusBatteryBonus(actor({ ib: 4 }), inCombat)).toBe(20);
  });

  it("второй и третий тест того же Хода — −10 за каждый предыдущий", () => {
    let a = actor({ ib: 5 });
    a = actor({ ib: 5, mark: compensatorTestMark(a, inCombat) });
    expect(sanctusBatteryBonus(a, inCombat)).toBe(15);
    a = actor({ ib: 5, mark: compensatorTestMark(a, inCombat) });
    expect(compensatorTestsThisTurn(a, inCombat)).toBe(2);
    expect(sanctusBatteryBonus(a, inCombat)).toBe(5);
  });

  it("не уходит ниже нуля (умолчание)", () => {
    const a = actor({ ib: 3, mark: { stamp: compensatorTurnStamp(inCombat), n: 2 } });
    expect(sanctusBatteryBonus(a, inCombat)).toBe(0);
  });

  it("следующий Ход — счёт заново", () => {
    const a = actor({ ib: 4, mark: { stamp: compensatorTurnStamp(inCombat), n: 3 } });
    expect(sanctusBatteryBonus(a, { ...inCombat, turn: 2 })).toBe(20);
    expect(sanctusBatteryBonus(a, { ...inCombat, round: 3 })).toBe(20);
  });

  it("вне боя Ход — 6 секунд игрового времени", () => {
    const a = actor({ ib: 4, mark: compensatorTestMark(actor(), { worldTime: 60 }) });
    expect(sanctusBatteryBonus(a, { worldTime: 65 })).toBe(10);
    expect(sanctusBatteryBonus(a, { worldTime: 66 })).toBe(20);
  });

  it("Батарея не в Процессах или её нет — бонуса нет", () => {
    expect(sanctusBatteryBonus(actor({ items: [battery(false)] }), inCombat)).toBe(0);
    expect(sanctusBatteryBonus(actor({ items: [] }), inCombat)).toBe(0);
    expect(hasSanctusBattery(actor({ items: [battery(false)] }))).toBe(true);
    expect(hasSanctusBattery(actor({ items: [{ type: "techPower", name: "Sanctus Vigour / Санктус Рвение", system: {} }] }))).toBe(false);
  });
});
