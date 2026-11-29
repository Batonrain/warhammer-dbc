// test/apps/blood-shield-turn.test.mjs — Кровавый Щит (core-13 п.5): тест W в конце Хода без убийства.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { bloodShieldTurnEnd, useBloodShieldKill } from "../../module/apps/blood-shield.mjs";

function smith(contribution = 4) {
  const flags = { bloodShieldAblative: contribution };
  const item = { type: "talent", name: "Blood Shield / Кровавый Щит", system: {}, flags: { "warhammer-dbc": {} } };
  const a = { name: "Кузнец", items: [item], system: { characteristics: { wp: { total: 40 } }, wounds: { ablative: 4, ablativeMax: 4 } },
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
    update: async d => { for (const [k, v] of Object.entries(d)) { const m = k.match(/^flags\.warhammer-dbc\.(.+)$/); if (m) flags[m[1]] = v; } } };
  a.items.find = fn => [item].find(fn);
  return { a, flags };
}
// Конец Хода приходит, когда бой уже перешёл к следующему: current — новый Ход,
// previous — закончившийся (как у ядра Foundry в updateCombat).
const combat = { id: "c", round: 2, turn: 1, combatant: { id: "next" }, previous: { round: 2, turn: 0, combatantId: "smith" } };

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
    flags.bloodShieldFedTurn = { combatId: "c", round: 2, combatantId: "smith" }; // метка, поставленная В Ход Кузнеца
    expect(await bloodShieldTurnEnd(a, combat)).toBe(null);
  });
  it("кнопка «Насытился» в свой Ход → в конце этого Хода теста нет (и на потолке щита тоже)", async () => {
    for (const contribution of [0, 4]) {
      const { a, flags } = smith(contribution);
      const weapon = { type: "weapon", name: "Демон-клинок", system: { equipped: true, daemonWeapon: { demonWb: 2, bound: true, subdued: true } }, flags: {} };
      a.items.push(weapon);
      a.items.find = fn => [...a.items].find(fn);
      globalThis.game.combat = { id: "c", round: 2, turn: 0, combatant: { id: "smith" } };   // идёт Ход Кузнеца
      await useBloodShieldKill(a, a.items[0]);
      flags.bloodShieldAblative ||= 4;
      expect(await bloodShieldTurnEnd(a, combat)).toBe(null);                              // бой уже перешёл дальше
      delete globalThis.game.combat;
    }
  });
  it("щита нет — теста нет", async () => {
    const { a } = smith(0);
    expect(await bloodShieldTurnEnd(a, combat)).toBe(null);
  });
});
