// Аудит 25.12, порция 3, п.9: «Заворожён» снимается в начале следующего Хода носителя.
import "../support/foundry-stub.mjs";
import { describe, it, expect, afterEach } from "vitest";
import { clearRaimentMarks } from "../../module/combat/resplendent-raiment.mjs";

const prev = { game: globalThis.game, canvas: globalThis.canvas };
afterEach(() => { globalThis.game = prev.game; globalThis.canvas = prev.canvas; });

function victim(casterUuid) {
  const flags = { seesOnlyCaster: { casterUuid } };
  return { flags, getFlag: (_ns, k) => flags[k], unsetFlag: async (_ns, k) => { delete flags[k]; } };
}

describe("clearRaimentMarks", () => {
  it("снимает только метки этого носителя; без носителя — все", async () => {
    const a = victim("Actor.x"), b = victim("Actor.y");
    globalThis.game = { ...prev.game, actors: [a, b] };
    globalThis.canvas = { scene: { tokens: [] } };
    await clearRaimentMarks("Actor.x");
    expect(a.flags.seesOnlyCaster).toBeUndefined();
    expect(b.flags.seesOnlyCaster).toBeTruthy();
    await clearRaimentMarks();
    expect(b.flags.seesOnlyCaster).toBeUndefined();
  });
});
