// test/rules/stuff-of-nightmares.test.mjs — Существо из Кошмаров (core-12-m п.9):
// «Иммунитет к Усталости (кроме от своих действий), ядам… радиации…».
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { addFatigue } from "../../module/sheets/tabs/conditions.mjs";
import { poisonImmunitySource } from "../../module/apps/naga-traits.mjs";
import { isImmuneToCondition } from "../../module/rules/condition-guards.mjs";

const SON = { type: "trait", name: "Stuff of Nightmares / Существо из Кошмаров", system: {}, flags: {} };
function creature(items = [SON]) {
  const a = { name: "Кошмар", type: "npc", items, effects: [],
    system: { fatigue: { value: 0 }, characteristics: { t: { bonus: 4 }, wp: { bonus: 4 } }, conditions: {} },
    getFlag: () => undefined, setFlag: async () => {},
    update: async d => { if (d["system.fatigue.value"] !== undefined) a.system.fatigue.value = d["system.fatigue.value"]; } };
  return a;
}

describe("Существо из Кошмаров", () => {
  it("Усталость извне (Крит, Горение, свойство оружия) не ложится; от своих действий — ложится", async () => {
    const a = creature();
    expect(await addFatigue(a, 2, { external: true })).toBeNull();
    expect(a.system.fatigue.value).toBe(0);
    await addFatigue(a, 1);
    expect(a.system.fatigue.value).toBe(1);
  });
  it("без Черты внешняя Усталость ложится как обычно", async () => {
    const a = creature([]);
    await addFatigue(a, 2, { external: true });
    expect(a.system.fatigue.value).toBe(2);
  });
  it("яды и радиация", () => {
    expect(poisonImmunitySource(creature())).toMatch(/Кошмаров/);
    expect(isImmuneToCondition(creature(), "radiation")).toBe(true);
    expect(isImmuneToCondition(creature(), "poisoned")).toBe(true);
    expect(isImmuneToCondition(creature([]), "radiation")).toBe(false);
  });
});
