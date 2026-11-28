// test/rules/noblesse-oblige.test.mjs — Благородство Обязывает (core-13 п.4):
// провал Страха/Подавления гасит Архетип Герольда до конца боя или сцены.
import { describe, it, expect } from "vitest";
import { timedSuppressions, suppressedArchetypes, itemShouldBeSuppressed, suppressibleArchetypeOf, HERALD } from "../../module/rules/archetype-suppression.mjs";

const herald = flag => ({ system: {}, items: [{ type: "trait", name: "Noblesse Oblige / Благородство Обязывает" }],
  flags: { "warhammer-dbc": { archetypeSuppression: flag } } });

describe("Благородство Обязывает", () => {
  it("срок «до конца боя» действует, пока бой идёт", () => {
    const a = herald({ [HERALD]: { combatId: "c1", reason: "Страх" } });
    expect(Object.keys(timedSuppressions(a, 0, id => id === "c1"))).toEqual([HERALD]);
    expect(timedSuppressions(a, 0, () => false)).toEqual({});
  });
  it("вне боя — до снятия", () => {
    const a = herald({ [HERALD]: { combatId: "", reason: "Подавление" } });
    expect(suppressedArchetypes(a, 0).has(HERALD)).toBe(true);
  });
  it("Таланты Герольда гаснут, сама Черта — нет", () => {
    const a = herald({ [HERALD]: { combatId: "", reason: "Страх" } });
    const ancient = { type: "talent", name: "Ancient / Древний" };
    expect(suppressibleArchetypeOf(ancient)).toBe(HERALD);
    expect(itemShouldBeSuppressed(a, ancient)).toBe(true);
    expect(suppressibleArchetypeOf(a.items[0])).toBe(null);
  });
  it("прежние сроки по времени работают как раньше", () => {
    const a = herald({ "Кузнец Крови": { until: 100, reason: "x" } });
    expect(Object.keys(timedSuppressions(a, 50))).toEqual(["Кузнец Крови"]);
    expect(timedSuppressions(a, 150)).toEqual({});
  });
});
