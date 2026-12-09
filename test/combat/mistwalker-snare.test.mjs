// test/combat/mistwalker-snare.test.mjs
// Допы 20:40, Туманоходец: телепорт выводит из Захвата и из пут (Snare —
// Беспомощность, combat/snare.mjs); прежде путы снимали вручную.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { prepareMistwalker } from "../../module/combat/master-of-executions.mjs";

describe("Туманоходец и путы", () => {
  it("после телепорта Беспомощность от пут снята", async () => {
    const updates = [];
    const actor = { name: "Палач", items: [], system: { conditions: { helpless: true } },
      update: async d => { updates.push(d); actor.system.conditions.helpless = false; } };
    game.user.targets = new Set();
    const prep = await prepareMistwalker(actor, { parent: { tokens: [] }, x: 0, y: 0, width: 1, height: 1 }, { meters: { meters: 10 } });
    expect(prep.ok).toBe(true);
    const lines = await prep.after({ ok: true });
    expect(updates.length).toBe(1);
    expect(lines.join(" ")).toMatch(/Беспомощность снята/);
  });
});
