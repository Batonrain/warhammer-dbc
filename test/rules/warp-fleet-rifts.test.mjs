// Прыжок флотилии и варп-разломы (Книга Пустоты v4, гл. IX, V5-24).
import { describe, it, expect } from "vitest";
import { fleetJumpMod, riftZone, riftStormStrength, containmentDeviceMod } from "../../module/rules/warp-fleet-rifts.mjs";
import { WARP_STORMS } from "../../module/constants/warp-travel.mjs";

describe("прыжок флотилии", () => {
  it("−5 за корабль, −5 за ступень класса, −10 за чужой двигатель, +10 за помощника (не больше кораблей)", () => {
    expect(fleetJumpMod({ otherShips: 3, classSteps: [1, 0, 2], unsyncedDrives: 1, assistants: 2 })).toBe(-15 - 15 - 10 + 20);
    expect(fleetJumpMod({ otherShips: 1, assistants: 5 })).toBe(5);
  });
});
describe("разломы", () => {
  it("зоны 1–6 / 7–10, сила шторма с перебросом 4–5, сдерживание −1", () => {
    expect([riftZone(6), riftZone(7)]).toEqual(["nearMaterium", "seething"]);
    expect(riftStormStrength([5, 4, 2])).toBe(2);
    expect(riftStormStrength([1], { contained: true })).toBe(1);
    expect(riftStormStrength([3], { contained: true })).toBe(2);
    expect([containmentDeviceMod("necron"), containmentDeviceMod("darkAge")]).toEqual([-30, -20]);
  });
  it("штрафы астропатии в шторме по v4", () => {
    expect(WARP_STORMS.map(r => r.astro.match(/−\d+/)?.[0] ?? null).slice(0, 3)).toEqual(["−20", "−40", "−60"]);
  });
});
