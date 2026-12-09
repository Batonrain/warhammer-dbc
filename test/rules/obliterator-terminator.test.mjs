// test/rules/obliterator-terminator.test.mjs — Облитератор поглотил Терминаторскую броню (стр. 128, 3-core-fc1c).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { superiorArmourAt, absorbedTerminatorArmour } from "../../module/rules/superior-armour.mjs";
import { desiredArmorFieldShields } from "../../module/combat/armor-field-shield.mjs";

const tartaros = (flags = {}, equipped = false) => ({ id: "t1", type: "armor", name: "Mk IV Tartaros / Мк IV Тартарос",
  system: { equipped, body: 14, apSecond: { head: 3, body: 5, arms: 4, legs: 4, kind: "super" } },
  flags: { "warhammer-dbc": { integratedShield: { ratingMax: 35, overload: 0, shieldType: "deflector" }, ...flags } },
  getFlag(_n, k) { return this.flags["warhammer-dbc"][k]; } });

describe("Облитератор и поглощённая Терминаторская броня", () => {
  it("поглощённая — сверхброня и встроенный щит действуют, хоть броня не надета", () => {
    const a = { items: [tartaros({ livingArsenal: true })] };
    expect(absorbedTerminatorArmour(a.items[0])).toBe(true);
    expect(superiorArmourAt(a, "body", "Торс").rating).toBe(5);
    expect(desiredArmorFieldShields(a)).toHaveLength(1);
  });
  it("просто лежит в инвентаре — ничего", () => {
    const a = { items: [tartaros()] };
    expect(superiorArmourAt(a, "body", "Торс").rating).toBe(0);
    expect(desiredArmorFieldShields(a)).toHaveLength(0);
  });
});
