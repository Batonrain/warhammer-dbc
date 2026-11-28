// test/sheets/tech-sanctus-battery.test.mjs
//
// Санктус Батарея (core-7 п.6, стр. 380) в живом тесте Компенсатора:
// +5×I.b, −10 за каждый предыдущий тест Компенсатора этого Хода.
// Чистая часть — test/rules/sanctus-battery.test.mjs; здесь — что
// activateTechMiracle её действительно спрашивает и отмечает тест.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { activateTechMiracle } from "../../module/sheets/tabs/tech.mjs";

function makeActor({ items = [] } = {}) {
  const actor = {
    id: "a1", name: "Техножрец",
    items,
    flags: {},
    system: {
      noosphereConnected: true, cognition: { value: 10, max: 10 },
      energy: { value: 10, max: 10 },
      characteristics: { t: { total: 50 }, int: { total: 40, bonus: 4 } },
      skills: { techUse: { total: 40 } },
      techFocus: [],
      techCompBonus: 0,
      corruptionBonus: 0
    },
    async update(data) {
      for (const [path, v] of Object.entries(data)) {
        if (!path.startsWith("flags.")) continue;
        const parts = path.split(".").slice(1);
        let o = actor.flags;
        for (const p of parts.slice(0, -1)) o = (o[p] ??= {});
        o[parts.at(-1)] = v;
      }
    }
  };
  return actor;
}

const compensatorItem = () => ({
  name: "Тестовый Компенсатор",
  system: {
    miracleType: "compensator", rating: 2, energyCost: 5, cognitionCost: 0,
    testSkill: "techUse", testMod: 0, iron: "", damage: "", weaponProps: []
  },
  update: async () => {}
});
const battery = sustained => ({ type: "techPower", name: "Sanctus Battery / Санктус Батарея", system: { sustained } });

beforeEach(resetCaptured);

describe("activateTechMiracle: Санктус Батарея", () => {
  it("Батарея в Процессах — первый тест +20 (I.b 4), второй +10", async () => {
    const actor = makeActor({ items: [battery(true)] });
    // Порог: T50 − 10×2 + 20 = 50.
    captured.dice = [45, 10];
    await activateTechMiracle(actor, compensatorItem());
    let msg = captured.chat.at(-1);
    expect(msg.content).toContain("Санктус Батарея +20");
    expect(msg.content).toMatch(/−\d+ ⚡ \(5→/);
    // Второй тест того же Хода: порог 40.
    captured.dice = [45, 10];
    await activateTechMiracle(actor, compensatorItem());
    msg = captured.chat.at(-1);
    expect(msg.content).toContain("Санктус Батарея +10");
    expect(msg.content).toContain("Провал, цена 5 ⚡");
  });

  it("Батарея не в Процессах — бонуса нет, но тест считается", async () => {
    const actor = makeActor({ items: [battery(false)] });
    captured.dice = [45, 10];
    await activateTechMiracle(actor, compensatorItem());
    expect(captured.chat.at(-1).content).not.toContain("Санктус Батарея");
    expect(actor.flags["warhammer-dbc"].compensatorTests.n).toBe(1);
  });
});
