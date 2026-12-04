// test/rules/palisade.test.mjs — стойка Частокол (стр. 38): Свободная Атака по
// атакующему оружием с меньшим Rng, чем древковое оружие персонажа.
import { describe, it, expect } from "vitest";
import { palisadeReach, palisadeTriggers } from "../../module/rules/palisade.mjs";

const spear = { type: "weapon", system: { equipped: true, meleeCategory: "Копьё", range: 3 } };
const sword = { type: "weapon", system: { equipped: true, meleeCategory: "Меч", range: 1 } };
const actor = (stance, items) => ({ system: { meleeStance: stance }, items });

describe("Частокол", () => {
  it("Rng копья", () => expect(palisadeReach(actor("rapidstrike", [spear, sword]))).toBe(3));
  it("меч Rng 1 по копейщику в Частоколе — атака", () => expect(palisadeTriggers(actor("rapidstrike", [spear]), 1)).toBe(true));
  it("такое же Rng — нет", () => expect(palisadeTriggers(actor("rapidstrike", [spear]), 3)).toBe(false));
  it("не в стойке — нет", () => expect(palisadeTriggers(actor("standard", [spear]), 1)).toBe(false));
  it("копьё не надето — нет", () => expect(palisadeTriggers(actor("rapidstrike", [{ ...spear, system: { ...spear.system, equipped: false } }]), 1)).toBe(false));
});
