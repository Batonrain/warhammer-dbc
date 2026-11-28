// test/rules/fear-bonus.test.mjs — core-10 п.9: Тёмная Душа +1 к Страху до максимума 4.
import { describe, it, expect } from "vitest";
import { fearWithBonus } from "../../module/rules/fear-bonus.mjs";

describe("Тёмная Душа: +1 к Страху, максимум 4", () => {
  it("без Страха — 1; Страх 2 — 3; Страх 4 — 4; Страх 5 от другого источника не снижается", () => {
    expect(fearWithBonus(0, 1)).toBe(1);
    expect(fearWithBonus(2, 1)).toBe(3);
    expect(fearWithBonus(4, 1)).toBe(4);
    expect(fearWithBonus(5, 1)).toBe(5);
    expect(fearWithBonus(2, 0)).toBe(2);
  });
});

import { darkSoulFearPlan } from "../../module/migrations/dark-soul-fear.mjs";
import { itemsCarryCapability, DARK_SOUL_FEAR_KEY } from "../../module/rules/fear-bonus.mjs";
import { packDocById } from "../support/pack-doc.mjs";

describe("пак и миграция Тёмной Души", () => {
  const pack = packDocById("packs-src/mutations/Общие_мутации", "i6UYOvh8Vl1yFyuI"); // Dark Soul / Тёмная Душа
  it("в паке — Возможность, а не выдача Черты «Страх (1)»", () => {
    expect(itemsCarryCapability([pack], DARK_SOUL_FEAR_KEY)).toBe(true);
    expect(pack.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).some(e => e.kind === "trait")).toBe(false);
  });
  it("старая копия получает новую Механику, выданная ею Черта Страха удаляется; новая копия не трогается", () => {
    const old = { id: "m1", type: "mutation", name: "Dark Soul / Тёмная Душа",
      flags: { "warhammer-dbc": { mechanics: [{ entries: [{ kind: "trait" }] }] } } };
    const fear = { id: "t1", type: "trait", name: "Fear (1) / Страх (1)", flags: { "warhammer-dbc": { grantedByItem: "m1" } } };
    const other = { id: "t2", type: "trait", name: "Fear (2) / Страх (2)", flags: {} };
    old.flags["warhammer-dbc"].mechanics[0].entries = [{ kind: "trait", sourceUuid: "Compendium.warhammer-dbc.traits.Item.ntYh2fH5Tv8GH4qA" }, { kind: "testMod", id: "gm-own" }];
    const plan = darkSoulFearPlan([old, fear, other], pack.flags["warhammer-dbc"].mechanics);
    const kinds = plan.updates[0]["flags.warhammer-dbc.mechanics"][0].entries.map(e => e.kind);
    expect(kinds).toEqual(["capability", "testMod"]);   // своя запись ГМа сохранена
    expect(plan.updates.map(u => u._id)).toEqual(["m1"]);
    expect(plan.deletes).toEqual(["t1"]);
    const fresh = { ...old, id: "m2", flags: structuredClone(pack.flags) };
    expect(darkSoulFearPlan([fresh], pack.flags["warhammer-dbc"].mechanics).updates).toEqual([]);
  });
});
