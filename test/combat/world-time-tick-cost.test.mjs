// Такт времени мира идёт раз в пару секунд по всем акторам мира. Сбор правил
// обходит все предметы актора (~0,7 мс), и девять сборов на каждого занимали
// клиент ГМа целиком (замер QA 07.12: шаги по 2–3 с, 134 актора).
import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { registerRuleSource } from "../../module/rules/sources.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import { sweepConditionClock } from "../../module/combat/condition-clock.mjs";

let gathers = 0;
registerRuleSource("_tickCost", () => { gathers++; return []; });

describe("часы Состояний здорового персонажа", () => {
  it("собирают правила не больше двух раз за такт", async () => {
    const system = new ACTOR_DATA_MODELS.character({}).toObject();
    Object.assign(system.wounds, { value: 10, max: 10, critical: 0 });
    const actor = { id: "a", uuid: "Actor.a", type: "character", name: "Здоровый", system, items: [], effects: [],
      statuses: new Set(), getFlag: () => undefined, setFlag: async () => {}, unsetFlag: async () => {}, update: async () => {} };
    gathers = 0;
    await sweepConditionClock(actor, { from: 1000, to: 1002 });
    expect(gathers).toBeLessThanOrEqual(2);
  });
});
