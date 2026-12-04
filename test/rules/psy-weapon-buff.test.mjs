// test/rules/psy-weapon-buff.test.mjs — Молоторукий (стр. 334) и Гефест: усиление безоружных от эPR.
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { buffValue } from "../../module/rules/psy-weapon-buff.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";

describe("Числа от эPR", () => {
  it("PR, ½PR (окр.▲), 2×PR, число", () => {
    expect(buffValue("PR", 5)).toBe(5);
    expect(buffValue("½PR", 5)).toBe(3);
    expect(buffValue("2×PR", 4)).toBe(8);
    expect(buffValue(3, 9)).toBe(3);
  });
});

describe("Молоторукий: безоружный удар получает +PR Dmg, +½PR Pen, Corrosive (½PR)", () => {
  const power = { type: "psychicPower", name: "Hammerhand / Молоторукий", system: { isSustained: true, sustainedEpr: 5,
    effects: { weaponBuff: { enabled: true, scope: "unarmed", damageMod: "PR", penMod: "½PR", addProps: [{ key: "corrosive", rating: "½PR" }] } } } };
  const fist = { id: "f", type: "weapon", name: "Кулак", flags: { "warhammer-dbc": { integralAttack: true } }, getFlag: (s, k) => k === "integralAttack", system: { weaponProps: [] } };
  const sword = { id: "s", type: "weapon", name: "Меч", flags: {}, getFlag: () => undefined, system: { equipped: true, weaponProps: [] } };
  const actor = { items: [power, fist, sword] };
  it("кулак — бонусы есть", () => {
    const fx = getModEffects(actor, fist);
    expect(fx.damageMod).toBe(5);
    expect(fx.penMod).toBe(3);
    expect(fx.addProps).toContainEqual({ key: "corrosive", rating: 3 });
  });
  it("меч — нет", () => {
    expect(getModEffects(actor, sword).damageMod).toBe(0);
  });
});
