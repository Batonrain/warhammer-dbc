// test/rules/vampire-thirst-max.test.mjs — 6-3: максимум Жажды Вампира по Стадиям (стр. 157–163) и остаток после траты.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resourcePoolDef, resourceSpendUpdates } from "../../module/rules/resource-pools.mjs";

const load = (dir, prefix) => JSON.parse(readFileSync(dir + readdirSync(dir).find(n => n.startsWith(prefix)), "utf8"));
const T = "packs-src/talents/Элитные_архетипы/Вампир/", TR = "packs-src/traits/Элитные_архетипы/Вампир/";
const thirst = load(TR, "The_Thirst");
const stage = n => load(T, `Pact_Stage_${n}_`);

describe("Жажда Вампира", () => {
  it("Черта Жажда + Стадии 1–2 — максимум 12; Стадии 1–5 — 24", () => {
    const a2 = { items: [thirst, stage(1), stage(2)], system: { resourcePools: { thirst: 6 } } };
    expect(resourcePoolDef(a2, "thirst", { rollData: {} }).max).toBe(12);
    const a5 = { items: [thirst, stage(1), stage(2), stage(3), stage(4), stage(5)], system: {} };
    expect(resourcePoolDef(a5, "thirst", { rollData: {} }).max).toBe(24);
  });
  it("Жажда 6, трата 3 — остаётся 3", () => {
    const a2 = { items: [thirst, stage(1), stage(2)], system: { resourcePools: { thirst: 6 } } };
    expect(resourceSpendUpdates(a2, "thirst", 3, { def: resourcePoolDef(a2, "thirst", { rollData: {} }) }).after).toBe(3);
  });
});
