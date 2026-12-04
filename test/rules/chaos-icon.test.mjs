// Икона Хаоса (core стр. 261) — rules/chaos-icon.mjs.
import { describe, it, expect } from "vitest";
import { heldChaosIcon, chaosIconInstabilityBonus } from "../../module/rules/chaos-icon.mjs";

const icon = held => ({ flags: { "warhammer-dbc": { chaosIcon: true, ...(held ? { heldHand: "right" } : {}) } } });
const who = items => ({ items });

describe("Икона Хаоса", () => {
  it("работает только в руке", () => {
    expect(heldChaosIcon(who([icon(true)]))).toBeTruthy();
    expect(heldChaosIcon(who([icon(false)]))).toBe(null);
  });
  it("+30 к Нестабильности в 30 м", () => {
    expect(chaosIconInstabilityBonus([{ actor: who([]), distance: 0 }, { actor: who([icon(true)]), distance: 30 }]).bonus).toBe(30);
    expect(chaosIconInstabilityBonus([{ actor: who([icon(true)]), distance: 31 }]).bonus).toBe(0);
    expect(chaosIconInstabilityBonus([{ actor: who([icon(false)]), distance: 5 }]).bonus).toBe(0);
  });
});
