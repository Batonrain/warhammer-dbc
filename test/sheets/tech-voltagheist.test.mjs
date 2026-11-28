// test/sheets/tech-voltagheist.test.mjs
//
// Активация чудес Вольтагейст (core-7 п.6): Капелла — только с Щитом в
// Процессах; Воздаяние — X = все заряды щита, тратятся при активации.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { activateTechMiracle } from "../../module/sheets/tabs/tech.mjs";

const NS = "warhammer-dbc";

function makeActor({ items = [], charges } = {}) {
  const actor = {
    id: "a1", name: "Электрожрец", uuid: "Actor.a1",
    items,
    flags: charges == null ? {} : { [NS]: { voltagheistCharges: charges } },
    system: {
      noosphereConnected: true, cognition: { value: 10, max: 10 },
      energy: { value: 10, max: 10 },
      characteristics: { t: { total: 50 }, int: { total: 40, bonus: 4 } },
      skills: { techUse: { total: 60 } },
      techFocus: [], techCompBonus: 0, corruptionBonus: 0
    },
    getFlag(ns, k) { return actor.flags[ns]?.[k]; },
    async setFlag(ns, k, v) { (actor.flags[ns] ??= {})[k] = v; },
    async update() {}
  };
  return actor;
}

const tp = (name, sys = {}) => ({
  type: "techPower", name,
  system: { miracleType: "", rating: 0, energyCost: 0, cognitionCost: 0, testSkill: "techUse", testMod: 0,
    iron: "", damage: "", weaponProps: [], extraTypes: [], ...sys },
  update: async () => {}
});

beforeEach(() => { resetCaptured(); captured.warnings.length = 0; });

describe("Вольтагейст Капелла: активация", () => {
  it("без Вольтагейст Щита в Процессах — отказ без броска", async () => {
    const chapel = tp("Voltagheist Chapel / Вольтагейст Капелла", { miracleType: "compensator", rating: 1 });
    const actor = makeActor({ items: [chapel, tp("Voltagheist Shield / Вольтагейст Щит", { sustained: false })] });
    await activateTechMiracle(actor, chapel);
    expect(captured.warnings.join()).toContain("только с Вольтагейст Щитом в Процессах");
    expect(captured.chat).toHaveLength(0);
  });
});

describe("Вольтагейст Воздаяние: X = заряды", () => {
  it("3 заряда — урон 3d10+I.b, заряды обнулены", async () => {
    const retr = { ...tp("Voltagheist Retribution / Вольтагейст Воздаяние", { miracleType: "passive", damage: "Xd10+I.b", damageType: "energy", energyCost: 1 }), uuid: "Item.retr" };
    const actor = makeActor({ items: [retr], charges: 3 });
    captured.dice = [10, 5, 5, 5];   // тест 10 ≤ 60, урон 5+5+5
    await activateTechMiracle(actor, retr);
    expect(actor.flags[NS].voltagheistCharges).toBe(0);
    expect(captured.chat.at(-1).content).toMatch(/Урон \([^)]*\): <b>19<\/b>/);
    // Кнопка урона несёт источник-Техночудо и уплаченные ⚡ (Люминен Вытягивание, combat/luminen-drain.mjs).
    expect(captured.chat.at(-1).content).toContain('data-tech-source="Item.retr;stubid;1"');
  });

  it("нет зарядов — отказ без броска", async () => {
    const retr = tp("Voltagheist Retribution / Вольтагейст Воздаяние", { miracleType: "passive", damage: "Xd10+I.b" });
    const actor = makeActor({ items: [retr], charges: 0 });
    await activateTechMiracle(actor, retr);
    expect(captured.warnings.join()).toContain("нет зарядов");
    expect(captured.chat).toHaveLength(0);
  });
});
