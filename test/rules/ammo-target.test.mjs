// test/rules/ammo-target.test.mjs — Псиболт и Праведник: +½ Cor.b цели (окр. вверх) урона (core стр. 204–205).
import { describe, it, expect } from "vitest";
import { targetCorruptionDamage, hasTargetCorruptionDamage } from "../../module/rules/ammo-target.mjs";

describe("урон от Порчи цели", () => {
  it("½ Cor.b вверх, без Порчи — 0", () => {
    expect(targetCorruptionDamage({ system: { corruptionBonus: 5 } })).toBe(3);
    expect(targetCorruptionDamage({ system: { corruptionBonus: 4 } })).toBe(2);
    expect(targetCorruptionDamage({ system: {} })).toBe(0);
  });
  it("флаг боеприпаса", () => {
    expect(hasTargetCorruptionDamage({ flags: { "warhammer-dbc": { targetCorruptionDmg: true } } })).toBe(true);
    expect(hasTargetCorruptionDamage({ flags: {} })).toBe(false);
  });
});
