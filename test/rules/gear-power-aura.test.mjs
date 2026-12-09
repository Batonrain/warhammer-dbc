// test/rules/gear-power-aura.test.mjs — Ошейник Кхорна: −30 к психотестам в 16 м (core стр. 249).
import { describe, it, expect } from "vitest";
import { powerAuraOf, powerAuraRules } from "../../module/rules/gear-power-aura.mjs";

const collar = (quality = "common") => ({ name: "Ошейник Кхорна", system: { quality },
  flags: { "warhammer-dbc": { powerAura: { label: "Ошейник Кхорна", radius: 16, value: -30, byQuality: { poor: { value: 0 } } } } } });

describe("Ошейник Кхорна", () => {
  it("Poor — без ауры", () => {
    expect(powerAuraOf(collar("poor"))).toBe(null);
    expect(powerAuraOf(collar())).toMatchObject({ value: -30, radius: 16 });
  });
  it("в 16 м — −30, дальше — ничего; две ауры не складываются", () => {
    expect(powerAuraRules([{ item: collar(), holder: "Берсерк", distance: 16 }])[0].effects[0])
      .toMatchObject({ kind: "rollBonus", target: "power", value: -30, auto: true });
    expect(powerAuraRules([{ item: collar(), distance: 17 }])).toEqual([]);
    expect(powerAuraRules([{ item: collar(), distance: 1 }, { item: collar(), distance: 2 }])).toHaveLength(1);
  });
});
