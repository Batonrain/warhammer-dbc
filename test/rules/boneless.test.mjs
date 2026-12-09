// test/rules/boneless.test.mjs — Бескостный (597-r5).
import { describe, it, expect } from "vitest";
// 597-r5: аморфная форма — Unnatural S −2.
import { bonelessUnnaturalSCut } from "../../module/rules/boneless.mjs";
describe("Бескостный: Unnatural S в аморфной форме", () => {
  const items = amorph => [{ type: "mutation", name: "Boneless / Бескостный" }, ...(amorph ? [{ type: "trait", name: "Amorphous / Аморфный" }] : [])];
  it("аморфная — −2 (не ниже 0); на ногах или без Unnatural S — ничего", () => {
    expect(bonelessUnnaturalSCut(items(true), 4)).toBe(2);
    expect(bonelessUnnaturalSCut(items(true), 1)).toBe(1);
    expect(bonelessUnnaturalSCut(items(false), 4)).toBe(0);
    expect(bonelessUnnaturalSCut(items(true), 0)).toBe(0);
  });
});
