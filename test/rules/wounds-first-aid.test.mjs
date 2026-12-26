// test/rules/wounds-first-aid.test.mjs
// wdbc-x1nz.2.103: счётчик «потеряно Ран после прошлой Первой Помощи».

import { describe, it, expect } from "vitest";
import { lostSinceFirstAidAfter } from "../../module/rules/wounds.mjs";

describe("lostSinceFirstAidAfter", () => {
  it("растёт на потерю Ран, включая уход в Критические", () => {
    expect(lostSinceFirstAidAfter(0, { value: 3, critical: 0 }, { value: 0, critical: 2 })).toBe(5);
  });
  it("лечение не уменьшает счётчик — undefined, не трогать", () => {
    expect(lostSinceFirstAidAfter(4, { value: 3, critical: 0 }, { value: 6, critical: 0 })).toBeUndefined();
  });
  it("помощь ещё не оказывали (null) — не ведётся", () => {
    expect(lostSinceFirstAidAfter(null, { value: 5, critical: 0 }, { value: 1, critical: 0 })).toBeUndefined();
  });
});

// Калечащее (core стр. 167): «снимается любой медицинской помощью или полным исцелением».
import { fullHealClearsCrippling } from "../../module/rules/wounds.mjs";
describe("fullHealClearsCrippling — полное исцеление снимает раны с шипами", () => {
  const w = (value, critical = 0) => ({ value, critical, max: 12 });
  it("Раны вернулись до максимума — снять", () => {
    expect(fullHealClearsCrippling(w(8), { value: 12 }, 1)).toBe(true);
  });
  it("из Критических до максимума одной записью — снять", () => {
    expect(fullHealClearsCrippling(w(0, 3), { value: 12, critical: 0 }, 1)).toBe(true);
  });
  it("не до конца или уже был на максимуме — не трогать", () => {
    expect(fullHealClearsCrippling(w(8), { value: 11 }, 1)).toBe(false);
    expect(fullHealClearsCrippling(w(12), { value: 12 }, 1)).toBe(false);
    expect(fullHealClearsCrippling(w(10, 2), { value: 12 }, 1)).toBe(false);
  });
  it("ран с шипами нет — нечего снимать; предел Саркофага (effectiveMax) — максимум", () => {
    expect(fullHealClearsCrippling(w(8), { value: 12 }, 0)).toBe(false);
    expect(fullHealClearsCrippling({ value: 5, critical: 0, max: 12, effectiveMax: 8 }, { value: 8 }, 2)).toBe(true);
  });
});
