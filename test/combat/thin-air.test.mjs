// test/combat/thin-air.test.mjs
//
// Удушье в разреженной атмосфере (core-11 п.1.3, стр. 484): тест T с
// модификатором ГМа, провал — Провалы урона во все Характеристики.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { rollThinAirTest, THIN_AIR_KEYS } from "../../module/combat/thin-air.mjs";

function makeActor(t = 40) {
  const flags = {};
  const a = {
    name: "Шахтёр", items: [],
    system: {
      characteristics: Object.fromEntries(THIN_AIR_KEYS.map(k => [k, { total: t, bonus: Math.floor(t / 10) }])),
      conditions: {}, fatigue: { value: 0 }, charLoss: {}, charLossAt: {}, charLossPortions: []
    },
    getFlag: (_s, k) => flags[k],
    update: async data => {
      for (const [path, v] of Object.entries(data)) {
        const m = path.match(/^flags\.warhammer-dbc\.(.+)$/);
        if (m) { flags[m[1]] = v; continue; }
        const parts = path.split(".");
        let node = a;
        for (const p of parts.slice(0, -1)) node = (node[p] ??= {});
        node[parts.at(-1)] = v;
      }
    }
  };
  return a;
}

beforeEach(() => {
  resetCaptured();
  globalThis.canvas = { scene: null };
  globalThis.game.time = { worldTime: 0 };
});

describe("rollThinAirTest", () => {
  it("сцена без отметки — теста нет", async () => {
    globalThis.game.scenes = { current: { getFlag: () => ({ temp: 20 }) } };
    expect(await rollThinAirTest(makeActor())).toBeNull();
    expect(captured.chat).toHaveLength(0);
  });

  it("провал — Провалы урона во все Характеристики, модификатор ГМа в Пороге", async () => {
    globalThis.game.scenes = { current: { getFlag: () => ({ lowOxygen: true, oxygenMod: -10 }) } };
    const a = makeActor(40);
    captured.nextRoll = 51; // Порог 30, провал на 3
    const res = await rollThinAirTest(a);
    expect(res).toEqual({ success: false, deg: 3 });
    expect(a.system.charLoss.ws).toBe(3);
    expect(a.system.charLoss.fel).toBe(3);
    expect(captured.chat[0].content).toContain("модификатор ГМа");
  });

  it("частота задана — второй тест раньше срока не катается", async () => {
    globalThis.game.scenes = { current: { getFlag: () => ({ lowOxygen: true, oxygenFreq: "каждый час" }) } };
    const a = makeActor();
    captured.nextRoll = 1;
    await rollThinAirTest(a);
    globalThis.game.time.worldTime = 600;
    expect(await rollThinAirTest(a)).toBeNull();
  });
});
