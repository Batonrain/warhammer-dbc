// test/combat/capability-cost-tech.test.mjs
//
// ⚙ (Когнитивность) и ⚡ (Энергия) как цена кнопки Конструктора (за столом 05.12,
// кандидат №1 разведки Аудита). Свои хранилища — system.cognition.value и
// system.energy.value. ⚙ — строго «хватает/нет»; ⚡ — нехватку можно добрать
// Усталостью с согласия игрока (стр. 367, rules/tech-process.mjs::energyShortfall).

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { CAPABILITY_COST_POOLS, capabilityCostLabel, capabilityCostGate, spendCapabilityCost }
  from "../../module/combat/capability-cost.mjs";

function actor({ cog = 3, en = 2, fatigue = 0 } = {}) {
  const a = {
    type: "character", name: "Техножрец",
    system: { cognition: { value: cog, max: 5 }, energy: { value: en, max: 5 }, fatigue: { value: fatigue },
      characteristics: { t: { bonus: 4, total: 40 }, wp: { bonus: 4, total: 40 } }, conditions: {} },
    updates: [],
    getFlag: () => undefined
  };
  a.update = async patch => {
    a.updates.push(patch);
    for (const [k, v] of Object.entries(patch)) {
      const parts = k.split(".").slice(1); let cur = a.system;
      for (const p of parts.slice(0, -1)) cur = (cur[p] ??= {});
      cur[parts.at(-1)] = v;
    }
  };
  return a;
}

beforeEach(() => resetCaptured());

describe("⚙/⚡ в списке цен кнопки", () => {
  it("оба пула заведены со своим хранилищем и подписью «N⚙»/«N⚡»", () => {
    expect(CAPABILITY_COST_POOLS.cognition.storage).toBe("system.cognition.value");
    expect(CAPABILITY_COST_POOLS.energy.storage).toBe("system.energy.value");
    expect(capabilityCostLabel({ pool: "cognition", amount: 2 })).toBe("2⚙");
    expect(capabilityCostLabel({ pool: "energy", amount: 1 })).toBe("1⚡");
  });
});

describe("⚙ — строго по наличию", () => {
  it("хватает — кнопка доступна, списание из system.cognition.value", async () => {
    const a = actor({ cog: 3 });
    expect(capabilityCostGate(a, { pool: "cognition", amount: 2 }).disabled).toBe(false);
    expect(await spendCapabilityCost(a, { pool: "cognition", amount: 2 }, "Якоря")).toBe(true);
    expect(a.system.cognition.value).toBe(1);
    expect(a.system.fate).toBeUndefined();
  });
  it("не хватает — кнопка серая с подсказкой, ничего не списано", async () => {
    const a = actor({ cog: 1 });
    const gate = capabilityCostGate(a, { pool: "cognition", amount: 2 });
    expect(gate.disabled).toBe(true);
    expect(gate.title).toContain("2⚙");
    expect(await spendCapabilityCost(a, { pool: "cognition", amount: 2 }, "Якоря")).toBe(false);
    expect(a.updates).toEqual([]);
  });
});

describe("⚡ — нехватка Усталостью (стр. 367)", () => {
  it("хватает — просто списание, без окна", async () => {
    const a = actor({ en: 2 });
    expect(await spendCapabilityCost(a, { pool: "energy", amount: 1 }, "Редуктор")).toBe(true);
    expect(a.system.energy.value).toBe(1);
    expect(captured.dialog).toBeNull();
  });
  it("не хватает — кнопка доступна; согласие: Катушка в 0, остаток Усталостью", async () => {
    const a = actor({ en: 1, fatigue: 0 });
    expect(capabilityCostGate(a, { pool: "energy", amount: 3 }).disabled).toBe(false);
    captured.confirmAnswer = true;
    expect(await spendCapabilityCost(a, { pool: "energy", amount: 3 }, "Редуктор")).toBe(true);
    expect(a.system.energy.value).toBe(0);
    expect(a.system.fatigue.value).toBe(2);
  });
  it("не хватает и отказ — ничего не списано", async () => {
    const a = actor({ en: 0 });
    captured.confirmAnswer = false;
    expect(await spendCapabilityCost(a, { pool: "energy", amount: 1 }, "Редуктор")).toBe(false);
    expect(a.updates).toEqual([]);
  });
});
