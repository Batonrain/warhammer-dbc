// core-6 п.4: одно Касание в Раунд.
import { describe, it, expect } from "vitest";
import { isTouchPower, touchUsedThisRound } from "../../module/rules/psy-touch.mjs";

describe("одно Касание в Раунд", () => {
  it("Касание — по типу силы или дополнительному типу", () => {
    expect(isTouchPower({ powerType: "touch" })).toBe(true);
    expect(isTouchPower({ powerType: "change", extraTypes: [{ type: "touch" }] })).toBe(true);
    expect(isTouchPower({ powerType: "attack", extraTypes: ["shoot"] })).toBe(false);
  });
  it("тот же бой и Раунд — занято; другой Раунд, другой бой, вне боя — свободно", () => {
    const mark = { combatId: "c1", round: 3 };
    expect(touchUsedThisRound(mark, { id: "c1", round: 3 })).toBe(true);
    expect(touchUsedThisRound(mark, { id: "c1", round: 4 })).toBe(false);
    expect(touchUsedThisRound(mark, { id: "c2", round: 3 })).toBe(false);
    expect(touchUsedThisRound(mark, null)).toBe(false);
  });
});
