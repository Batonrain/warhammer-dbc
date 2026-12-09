// test/combat/infamy-speed-awaken.test.mjs — core-10 п.4 (стр. 438): Скорость и Пробуждение.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { speedInitiativeFormula, awakenDue, awakenMark, processAwakenTurnStart } from "../../module/combat/infamy-speed-awaken.mjs";

describe("Скорость: кубик Инициативы — 10", () => {
  it("1d10 → 10, бонусы остаются; 3d10kh1 (Преимущество) → 10", () => {
    expect(speedInitiativeFormula("1d10 + @initiative + @initiativeMod")).toBe("10 + @initiative + @initiativeMod");
    expect(speedInitiativeFormula("3d10kh1 + @initiative")).toBe("10 + @initiative");
  });
});

describe("Пробуждение: «без сознания» снимается в начале следующего Хода", () => {
  const combat = (round, id = "c1") => ({ id, round });
  it("в том же Раунде — рано; в следующем — пора; другой бой или вне боя — пора", () => {
    const m = awakenMark(combat(3));
    expect(awakenDue(m, combat(3))).toBe(false);
    expect(awakenDue(m, combat(4))).toBe(true);
    expect(awakenDue(m, combat(1, "c2"))).toBe(true);
    expect(awakenDue(null, combat(4))).toBe(false);
  });
  it("начало Хода снимает Состояние и метку", async () => {
    const flags = { infamyAwaken: { combatId: "c1", round: 3 } };
    const ups = [];
    const a = { name: "Чемпион", system: { conditions: { unconscious: true } },
      getFlag: (_s, k) => flags[k], unsetFlag: async (_s, k) => { delete flags[k]; }, update: async d => ups.push(d) };
    await processAwakenTurnStart(a, combat(4));
    expect(flags.infamyAwaken).toBeUndefined();
    expect(Object.keys(ups[0] ?? {}).some(k => k.includes("unconscious"))).toBe(true);
  });
});
