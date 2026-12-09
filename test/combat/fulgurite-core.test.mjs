// test/combat/fulgurite-core.test.mjs
//
// Фульгуритовое Ядро (core-7 п.6, стр. 372): Реакцией нивелирует попадание
// E(El) целиком и возвращает 1 ⚡ (цена 1 ⚡ — нетто ноль).

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { applyDamageToActor } from "../../module/combat/damage.mjs";
import { fulguriteEnergy } from "../../module/combat/fulgurite-core.mjs";

const core = () => ({ type: "techPower", name: "Fulgurite Core / Фульгуритовое Ядро", system: { iron: "", testMod: 0 } });

function makeActor({ items = [core()], energy = 2 } = {}) {
  const actor = {
    id: "p", uuid: "Actor.p", name: "Электрожрец", type: "character", flags: {},
    system: {
      noosphereConnected: true,
      absorption: { body: 0, toughnessBonus: 0, propFlags: {}, wornOnly: {} },
      characteristics: { t: { total: 30, bonus: 3 }, wp: { bonus: 3 } },
      skills: { techUse: { total: 50 } },
      energy: { value: energy, max: 6 },
      fatigue: { value: 0, max: 10 },
      reactions: { value: 1 },
      wounds: { value: 20, critical: 0, max: 20 }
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

const hit = (damageSubtype = "electrical") => ({
  rawDamage: 12, penetration: 0, damageType: "energy", damageSubtype, hitLocation: "Торс", attackerName: "Враг", weaponName: "Дуговое ружьё"
});

beforeEach(resetCaptured);

describe("Фульгуритовое Ядро", () => {
  it("E(El), согласие, тест успешен — попадание нивелировано, ⚡ без изменений", async () => {
    const actor = makeActor();
    captured.dice = [20];               // Tech-Use 20 ≤ 50
    await applyDamageToActor(actor, hit());
    expect(actor.system.wounds.value).toBe(20);
    expect(actor.system.energy.value).toBe(2);
    expect(captured.dialog?.window?.title).toBe("Фульгуритовое Ядро");
  });

  it("успех не срезает ⚡ выше базового max до него: потолок — maxTotal (Катушки)", async () => {
    const actor = makeActor({ energy: 18 });
    Object.assign(actor.system.energy, { max: 10, maxTotal: 20 });
    captured.dice = [20];
    await applyDamageToActor(actor, hit());
    expect(actor.system.energy.value).toBe(18);
  });

  it("тест провален — урон проходит", async () => {
    const actor = makeActor();
    captured.dice = [90];
    await applyDamageToActor(actor, hit());
    expect(actor.system.wounds.value).toBeLessThan(20);
    expect(actor.system.energy.value).toBe(2);
  });

  it("отказ в окне — урон проходит, теста нет", async () => {
    const actor = makeActor();
    captured.confirmAnswer = false;
    await applyDamageToActor(actor, hit());
    expect(actor.system.wounds.value).toBeLessThan(20);
  });

  it("не E(El) или нет Ядра — окна нет", async () => {
    const a = makeActor();
    await applyDamageToActor(a, hit("burning"));
    expect(captured.dialog).toBeFalsy();
    const b = makeActor({ items: [] });
    await applyDamageToActor(b, hit());
    expect(captured.dialog).toBeFalsy();
  });

  it("энергия: нет ⚡ — цена Усталостью, +1 ⚡ назад; не выше максимума", () => {
    expect(fulguriteEnergy(0, 6)).toEqual({ energy: 1, fatigue: 1 });
    expect(fulguriteEnergy(6, 6)).toEqual({ energy: 6, fatigue: 0 });
  });
});

// Омнимнезис у Фульгуритового Ядра (7-core): переброс за 1 ⚙, если Талант есть и ⚙ хватает.
import { omnimnesisRerollAllowed } from "../../module/combat/fulgurite-core.mjs";
describe("Фульгуритовое Ядро: Омнимнезис", () => {
  const talent = { type: "talent", name: "Omnimnesis / Омнимнезис", system: {} };
  it("Талант и 1 ⚙ — переброс доступен; без ⚙ или без Таланта — нет", () => {
    expect(omnimnesisRerollAllowed({ items: [talent], system: { cognition: { value: 1 } } })).toBe(true);
    expect(omnimnesisRerollAllowed({ items: [talent], system: { cognition: { value: 0 } } })).toBe(false);
    expect(omnimnesisRerollAllowed({ items: [], system: { cognition: { value: 3 } } })).toBe(false);
  });
});
