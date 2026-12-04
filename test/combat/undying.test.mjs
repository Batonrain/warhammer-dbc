// test/combat/undying.test.mjs — Неумирающий (core-12-m п.9): при Крите «Смерть»
// не умирает сразу — без сознания 1d5 Раундов; Раны подняты до −7 — приходит в себя.
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { undyingVerdict, startUndyingDeath, checkUndying, hasUndying, UNDYING_FLAG } from "../../module/combat/undying.mjs";

function undead(critical = 12) {
  const flags = {};
  const a = { uuid: "Actor.u", name: "Неумирающий", type: "npc", isOwner: true, effects: [],
    items: [{ type: "trait", name: "Undying / Неумирающий", system: {}, flags: {} }],
    system: { wounds: { value: 0, critical, max: 12 }, conditions: {} },
    getFlag: (_n, k) => flags[k], setFlag: async (_n, k, v) => { flags[k] = v; },
    update: async d => { for (const [k, v] of Object.entries(d)) {
      if (k === `flags.warhammer-dbc.${UNDYING_FLAG}`) flags[UNDYING_FLAG] = v;
      else if (k === `flags.warhammer-dbc.-=${UNDYING_FLAG}`) delete flags[UNDYING_FLAG];
      else if (k === "system.conditions.unconscious") a.system.conditions.unconscious = v;
      else if (k === "flags.warhammer-dbc.deceased") flags.deceased = v;
    } } };
  return { a, flags };
}

beforeEach(() => { resetCaptured(); captured.dice = []; });

describe("Неумирающий", () => {
  it("исход: Раны −7 и выше — в себя; срок вышел — смерть; иначе ждём", () => {
    expect(undyingVerdict({ critical: 7, turnsLeft: 3 })).toBe("recover");
    expect(undyingVerdict({ critical: 9, turnsLeft: 0 })).toBe("die");
    expect(undyingVerdict({ critical: 9, turnsLeft: 1 })).toBe("wait");
  });
  it("Черта узнаётся по имени", () => { expect(hasUndying(undead().a)).toBe(true); });
  it("Крит «Смерть»: без сознания на 1d5; два своих Хода с Ранами −12 — смерть", async () => {
    const { a, flags } = undead(12);
    captured.dice = [2];
    await startUndyingDeath(a);
    expect(flags[UNDYING_FLAG]).toEqual({ turns: 2 });
    expect(a.system.conditions.unconscious).toBeTruthy();
    expect(await checkUndying(a, { tick: true })).toBe("wait");
    expect(await checkUndying(a, { tick: true })).toBe("die");
    expect(flags[UNDYING_FLAG]).toBeUndefined();
  });
  it("вылечили до −6 — в конце Хода приходит в себя", async () => {
    const { a, flags } = undead(12);
    captured.dice = [5];
    await startUndyingDeath(a);
    a.system.wounds.critical = 6;
    expect(await checkUndying(a, { tick: true })).toBe("recover");
    expect(a.system.conditions.unconscious).toBeFalsy();
    expect(flags.deceased).toBeUndefined();
  });
});

// Лечение при умирании: Бесчестие идёт в Отрицательные Раны (исключение Черты).
import { computeWoundHealing } from "../../module/sheets/tabs/wounds.mjs";
describe("лечение Неумирающего при умирании", () => {
  it("лечение сперва снимает Отрицательные Раны — 12 → 6 даёт «в себя»", () => {
    const sys = { wounds: { value: 0, critical: 12, max: 12 } };
    const p = computeWoundHealing(sys, 6);
    expect(p["system.wounds.critical"]).toBe(6);
    expect(undyingVerdict({ critical: p["system.wounds.critical"], turnsLeft: 1 })).toBe("recover");
  });
});
