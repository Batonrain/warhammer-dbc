// test/combat/vehicle-melta-reinforced.test.mjs
//
// Сверка core, пачка 2: Melta (05-01) — «При стрельбе по цели на Короткой
// дистанции или ближе ... игнорирует Трейт техники Reinforced Armour».
// Укреплённая Броня делит глубину отрицательной Структуры для крита вдвое
// (traitFlags.critHalved) — у Мельты вблизи (meltaActive) деления нет.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { applyDamageToActor } from "../../module/combat/damage.mjs";

function reinforcedTank() {
  return {
    id: "veh1", name: "Лэндрейдер", type: "vehicle", uuid: "Actor.veh1",
    system: {
      armour: { side: 0, front: 0, rear: 0 },
      structure: { value: 2, critical: 0, max: 10 },
      voidShields: [], derived: { traitFlags: { critHalved: true } }
    },
    getActiveTokens: () => [],
    async update(data) {
      if (data["system.structure.value"]    !== undefined) this.system.structure.value    = data["system.structure.value"];
      if (data["system.structure.critical"] !== undefined) this.system.structure.critical = data["system.structure.critical"];
    }
  };
}
const hit = (over) => ({ rawDamage: 8, penetration: 0, damageType: "energy", side: "side", hitLocation: "Корпус", ...over });

beforeEach(resetCaptured);

describe("Мельта вблизи против Укреплённой Брони", () => {
  it("без Мельты — крит по половине глубины", async () => {
    await applyDamageToActor(reinforcedTank(), hit({}));
    expect(captured.chat.at(-1).content).toContain("Укреплённая: 6→3");
  });
  it("Мельта на Короткой — Укреплённая не действует", async () => {
    await applyDamageToActor(reinforcedTank(), hit({ meltaActive: true }));
    const card = captured.chat.at(-1).content;
    expect(card).toContain("Мельта: Укреплённая не действует");
    expect(card).not.toContain("Укреплённая: 6→3");
  });
});
