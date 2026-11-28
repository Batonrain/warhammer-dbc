// test/apps/blood-shield-turn.test.mjs — Кровавый Щит (core-13 п.5): тест W в конце Хода без убийства.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { bloodShieldTurnEnd } from "../../module/apps/blood-shield.mjs";

function smith(contribution = 4) {
  const flags = { bloodShieldAblative: contribution };
  const item = { type: "talent", name: "Blood Shield / Кровавый Щит", system: {}, flags: { "warhammer-dbc": {} } };
  const a = { name: "Кузнец", items: [item], system: { characteristics: { wp: { total: 40 } }, wounds: { ablative: 4, ablativeMax: 4 } },
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
    update: async d => { for (const [k, v] of Object.entries(d)) { const m = k.match(/^flags\.warhammer-dbc\.(.+)$/); if (m) flags[m[1]] = v; } } };
  a.items.find = fn => [item].find(fn);
  return { a, flags };
}
const combat = { id: "c", round: 2, turn: 0 };

beforeEach(resetCaptured);
describe("Кровавый Щит: конец Хода", () => {
  it("Ход без убийства — тест W+0; успех — следующий с −10", async () => {
    const { a, flags } = smith();
    captured.nextRoll = 30;
    expect(await bloodShieldTurnEnd(a, combat)).toBe(true);
    expect(flags.bloodShieldStreak).toBe(1);
    captured.nextRoll = 35; // 40−10 = 30 → провал
    expect(await bloodShieldTurnEnd(a, { ...combat, round: 3 })).toBe(false);
  });
  it("насытился в этот Ход — теста нет", async () => {
    const { a, flags } = smith();
    flags.bloodShieldFedTurn = { combatId: "c", round: 2, turn: 0 };
    expect(await bloodShieldTurnEnd(a, combat)).toBe(null);
  });
  it("щита нет — теста нет", async () => {
    const { a } = smith(0);
    expect(await bloodShieldTurnEnd(a, combat)).toBe(null);
  });
});
