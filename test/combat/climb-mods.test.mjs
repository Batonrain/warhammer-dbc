// test/combat/climb-mods.test.mjs
// QA core-4 п.11: Альпинистская Разгрузка (+30, сама, область «Карабканье») доходит
// до теста; общий бонус Athletics не задваивается (его уже кладёт сбор теста).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { climbOnlyMods } from "../../module/combat/movement-actions.mjs";

const actorWith = entries => {
  const item = { id: "g", name: "Снаряжение", type: "gear", system: { equipped: true },
    flags: { "warhammer-dbc": { mechanics: [{ id: "g1", operator: "AND", entries }] } } };
  return { items: Object.assign([item], { contents: [item] }), system: { characteristics: {} } };
};

describe("climbOnlyMods", () => {
  it("+30 Разгрузки (modAuto, climbing) — есть; +10 Athletics — нет", () => {
    const a = actorWith([
      { id: "e1", kind: "testMod", modScope: "climbing", modValueMode: "flat", value: 30, modAuto: true, label: "Разгрузка" },
      { id: "e2", kind: "testMod", modScope: "skill", skillKey: "athletics", modValueMode: "flat", value: 10, label: "Атлет" }
    ]);
    const mods = climbOnlyMods(a);
    expect(mods.map(m => m.value)).toEqual([30]);
  });
});
