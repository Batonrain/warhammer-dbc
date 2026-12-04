// Проблескамень (core стр. 261) — rules/glimmerstone.mjs и потолок PR в облаке.
import { describe, it, expect } from "vitest";
import { glimmerMark, glimmerActive } from "../../module/rules/glimmerstone.mjs";
import { manifestPrCeiling } from "../../module/rules/psyker-talents.mjs";

describe("Проблескамень: облако", () => {
  it("в бою — до Раунда старта + N, только своего боя", () => {
    const f = glimmerMark(3, { combatId: "c1", round: 2 });
    expect(glimmerActive(f, { combatId: "c1", round: 5 })).toBe(true);
    expect(glimmerActive(f, { combatId: "c1", round: 6 })).toBe(false);
    expect(glimmerActive(f, { combatId: "c2", round: 3 })).toBe(false);
  });
  it("вне боя — 6 с на Ход", () => {
    const f = glimmerMark(2, { worldTime: 100 });
    expect(glimmerActive(f, { worldTime: 112 })).toBe(true);
    expect(glimmerActive(f, { worldTime: 113 })).toBe(false);
    expect(glimmerActive(null, { worldTime: 0 })).toBe(false);
  });
  it("в облаке поддержание не снижает потолок PR", () => {
    const actor = (flag) => ({ system: { psyker: { rating: 5, currentRating: 2 } }, items: [], flags: { "warhammer-dbc": flag ? { glimmerCloud: flag } : {} } });
    const on = glimmerMark(2, { combatId: "c1", round: 1 });
    expect(manifestPrCeiling(actor(on), {}, { combatId: "c1", round: 1 })).toMatchObject({ max: 5, ignored: "glimmer" });
    expect(manifestPrCeiling(actor(null), {}, { combatId: "c1", round: 1 })).toMatchObject({ max: 2, ignored: "" });
    expect(manifestPrCeiling(actor(on), {}, { combatId: "c1", round: 9 })).toMatchObject({ max: 2 });
  });
});
