// test/rules/swift-weapon.test.mjs — Быстрая/Молниеносная «только одним оружием в Ход» (core-12-m п.10).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { swiftWeaponBlock, markSwiftWeapon } from "../../module/rules/swift-weapon.mjs";

const actor = () => { const f = {}; return { uuid: "A", getFlag: (_s, k) => f[k], setFlag: async (_s, k, v) => { f[k] = v; } }; };
const combat = (round) => ({ id: "c", round, turn: 0, turns: [] });

describe("одним оружием в Ход", () => {
  it("тем же оружием — можно, другим — нет", async () => {
    const a = actor();
    await markSwiftWeapon(a, "sword", combat(2));
    expect(swiftWeaponBlock(a, "sword", combat(2))).toBe("");
    expect(swiftWeaponBlock(a, "axe", combat(2))).toMatch(/одним оружием/);
  });
  it("следующий Ход — снова любым", async () => {
    const a = actor();
    await markSwiftWeapon(a, "sword", combat(2));
    expect(swiftWeaponBlock(a, "axe", combat(3))).toBe("");
  });
  it("вне боя — без ограничения", () => {
    expect(swiftWeaponBlock(actor(), "axe", null)).toBe("");
  });
});
