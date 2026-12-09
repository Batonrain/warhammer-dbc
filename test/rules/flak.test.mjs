// test/rules/flak.test.mjs — Флак: прямое попадание без удвоения AP против X(Fr) (решение Сергея 29.11 20:16–20:17).
import { describe, it, expect } from "vitest";
import { flakDirectHit, evadedAfter, EVADED_KEEP } from "../../module/rules/flak.mjs";
import { resolveArmorAbsorptionAP } from "../../module/combat/armor-properties.mjs";

describe("Флак: прямое попадание", () => {
  const base = { primaryTokens: ["Scene.s.Token.a"], attackId: "atk-1" };
  it("1) граната попала в цель, без Избегания — прямое", () => {
    expect(flakDirectHit({ ...base, tokenUuid: "Scene.s.Token.a" })).toBe(true);
  });
  it("2) цель уклонилась, но в радиусе — не прямое", () => {
    expect(flakDirectHit({ ...base, tokenUuid: "Scene.s.Token.a", evaded: ["atk-1"] })).toBe(false);
  });
  it("3) сосед в радиусе — не прямое; 4) промах — целей броска нет, не прямое", () => {
    expect(flakDirectHit({ ...base, tokenUuid: "Scene.s.Token.b" })).toBe(false);
    expect(flakDirectHit({ primaryTokens: [], tokenUuid: "Scene.s.Token.a" })).toBe(false);
  });
  it("список уклонений не растёт сверх предела", () => {
    let l = [];
    for (let i = 0; i < EVADED_KEEP + 5; i++) l = evadedAfter(l, `a${i}`);
    expect(l).toHaveLength(EVADED_KEEP);
    expect(l.at(-1)).toBe(`a${EVADED_KEEP + 4}`);
  });
});

describe("Флак: AP против X(Fr)", () => {
  const flags = { doubleApVsSubtype: { fragmentation: true } };
  const ap = directHit => resolveArmorAbsorptionAP({ baseArmorAP: 4, damageType: "blast", damageSubtype: "fragmentation", flags, directHit });
  it("задело радиусом — ×2, прямое — без удвоения", () => {
    expect(ap(false)).toBe(8);
    expect(ap(true)).toBe(4);
  });
});
