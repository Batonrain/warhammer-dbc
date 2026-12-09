// test/combat/luminen-drain.test.mjs
//
// Люминен Вытягивание (core-7 п.6): Люминен Шок нанёс непоглощённый урон —
// техножрецу возврат цены Шока и +1 ⚡ (раз за активацию), цели +1 Усталости.

import "../support/foundry-stub.mjs";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { applyDamageToActor } from "../../module/combat/damage.mjs";
import { techSourceAttr, parseTechSource, luminenDrainGain } from "../../module/combat/luminen-drain.mjs";

const NS = "warhammer-dbc";

function makeActor({ name, energy = 0, items = [], wounds = 20 } = {}) {
  const actor = {
    id: name, uuid: `Actor.${name}`, name, type: "character", flags: {},
    system: {
      absorption: { body: 0, toughnessBonus: 0, propFlags: {}, wornOnly: {} },
      characteristics: { t: { total: 30, bonus: 3 }, wp: { bonus: 3 } },
      energy: { value: energy, max: 6 },
      fatigue: { value: 0, max: 10 },
      wounds: { value: wounds, critical: 0, max: 20 }
    },
    items: Object.assign([...items], { contents: items }),
    getFlag(ns, k) { return actor.flags[ns]?.[k]; },
    async setFlag(ns, k, v) { (actor.flags[ns] ??= {})[k] = v; },
    async unsetFlag(ns, k) { delete actor.flags[ns]?.[k]; },
    async update(data) {
      for (const [k, v] of Object.entries(data)) {
        const parts = k.split(".");
        if (parts[0] !== "system") continue;
        let o = actor.system;
        for (const p of parts.slice(1, -1)) o = (o[p] ??= {});
        o[parts.at(-1)] = v;
      }
    },
    async updateEmbeddedDocuments() { return []; }
  };
  return actor;
}

function priestWithShock({ drain = true, energy = 2 } = {}) {
  const shock = { type: "techPower", name: "Luminen Shock / Люминен Шок", uuid: "Item.shock", system: {} };
  const items = [shock, ...(drain ? [{ type: "techPower", name: "Luminen Drain / Люминен Вытягивание", system: {} }] : [])];
  const priest = makeActor({ name: "Жрец", energy, items });
  shock.parent = priest;
  globalThis.fromUuid = async (u) => (u === shock.uuid ? shock : null);
  return { priest, shock };
}

const hit = (techSource, rawDamage = 12) => ({
  rawDamage, penetration: 2, damageType: "energy", damageSubtype: "electrical", hitLocation: "Торс",
  attackerName: "Жрец", weaponName: "Люминен Шок", techSource
});

beforeEach(resetCaptured);
afterEach(() => { globalThis.fromUuid = async () => null; });

describe("Люминен Вытягивание", () => {
  it("непоглощённый урон: цель +1 Усталости, жрец — цена Шока назад и +1 ⚡", async () => {
    const { priest, shock } = priestWithShock({ energy: 2 });
    const target = makeActor({ name: "Сервитор" });
    await applyDamageToActor(target, hit(techSourceAttr(shock, "act1", 1)));
    expect(target.system.fatigue.value).toBe(1);
    expect(priest.system.energy.value).toBe(4);
  });

  it("вторая цель той же активации — Усталость да, ⚡ второй раз нет", async () => {
    const { priest, shock } = priestWithShock({ energy: 2 });
    const a = makeActor({ name: "А" }), b = makeActor({ name: "Б" });
    await applyDamageToActor(a, hit(techSourceAttr(shock, "act1", 1)));
    await applyDamageToActor(b, hit(techSourceAttr(shock, "act1", 1)));
    expect(b.system.fatigue.value).toBe(1);
    expect(priest.system.energy.value).toBe(4);
  });

  it("без Вытягивания на листе — ничего", async () => {
    const { priest, shock } = priestWithShock({ drain: false, energy: 2 });
    const target = makeActor({ name: "Сервитор" });
    await applyDamageToActor(target, hit(techSourceAttr(shock, "act1", 1)));
    expect(target.system.fatigue.value).toBe(0);
    expect(priest.system.energy.value).toBe(2);
  });

  it("урон полностью поглощён — ничего", async () => {
    const { priest, shock } = priestWithShock({ energy: 2 });
    const target = makeActor({ name: "Танк" });
    target.system.absorption.body = 30;
    await applyDamageToActor(target, hit(techSourceAttr(shock, "act1", 1)));
    expect(target.system.fatigue.value).toBe(0);
    expect(priest.system.energy.value).toBe(2);
  });

  it("не выше максимума Катушки; разбор метки", () => {
    expect(parseTechSource("Item.x;a;2")).toEqual({ uuid: "Item.x", act: "a", enPaid: 2 });
    const p = { system: { energy: { value: 5, max: 6 } }, flags: {} };
    expect(luminenDrainGain(p, { act: "z", enPaid: 1 })).toBe(1);
    // Потолок — с Катушками и имплантами (maxTotal), не базовый max.
    const coils = { system: { energy: { value: 15, max: 10, maxTotal: 20 } }, flags: {} };
    expect(luminenDrainGain(coils, { act: "z", enPaid: 1 })).toBe(2);
  });
});
