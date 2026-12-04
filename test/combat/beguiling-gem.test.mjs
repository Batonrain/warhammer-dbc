// test/combat/beguiling-gem.test.mjs — Заманчивый Самоцвет (core стр. 243): кто проходит тест и кто иммунен.
import { describe, it, expect } from "vitest";
import { beguilingGemOn, beguileExempt, beguileImmune } from "../../module/combat/beguiling-gem.mjs";

describe("Заманчивый Самоцвет", () => {
  const gem = { name: "Самоцвет", flags: { "warhammer-dbc": { beguilingGem: true } } };
  it("надетый самоцвет находится, снятый — нет", () => {
    expect(beguilingGemOn({ items: [gem] })).toBe(gem);
    expect(beguilingGemOn({ items: [gem] }, () => false)).toBe(null);
  });
  it("орки и кхорниты — без теста", () => {
    expect(beguileExempt({ system: { alignment: "heretic", patronGod: "khorne" } })).toBe(true);
    expect(beguileExempt({ name: "Орк-Босс", system: {} })).toBe(true);
    expect(beguileExempt({ name: "Гвардеец", system: { race: "human" } })).toBe(false);
  });
  it("иммунитет — по бою и носителю", () => {
    const a = { flags: { "warhammer-dbc": { beguileImmune: ["c1:Actor.t"] } } };
    expect(beguileImmune(a, "Actor.t", "c1")).toBe(true);
    expect(beguileImmune(a, "Actor.t", "c2")).toBe(false);
    expect(beguileImmune(a, "Actor.x", "c1")).toBe(false);
  });
});
