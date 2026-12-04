// test/rules/torture-tools.test.mjs
import { describe, it, expect } from "vitest";

// Пыточные Инструменты (core стр. 261): +20 (Poor +10), урон провала 1d5−1 (Poor — 1d10), Good/Best +1d5 Успехов.
import { tortureToolsOf, tortureToolsEffect } from "../../module/rules/torture.mjs";
describe("Пыточные Инструменты", () => {
  const tools = q => ({ system: { quality: q }, flags: { "warhammer-dbc": { tortureTools: true } } });
  const torturer = (rank, items) => ({ system: { skills: { interrogate: { rank } } }, items });
  it("нужен Interrogate не ниже +0", () => {
    expect(tortureToolsOf(torturer("untrained", [tools("common")]))).toBe(null);
    expect(tortureToolsOf(torturer("trained", [tools("common")]))).toBeTruthy();
  });
  it("эффект по Качеству", () => {
    expect(tortureToolsEffect(tools("common"))).toEqual({ bonus: 20, botch: "1d5-1", extraSuccesses: "" });
    expect(tortureToolsEffect(tools("poor"))).toEqual({ bonus: 10, botch: "1d10", extraSuccesses: "" });
    expect(tortureToolsEffect(tools("best")).extraSuccesses).toBe("1d5");
    expect(tortureToolsEffect(null)).toEqual({ bonus: 0, botch: "1d10", extraSuccesses: "" });
  });
});

// Камера Депривации (core стр. 261): снимает иммунитет Метки Слаанеш, жертва Размером до 1.
import { deprivationChamberOf, fitsDeprivationChamber, tortureBlocked } from "../../module/rules/torture.mjs";
describe("Камера Депривации", () => {
  it("находится по флагу", () => {
    const chamber = { flags: { "warhammer-dbc": { deprivationChamber: true } } };
    expect(deprivationChamberOf({ items: [chamber] })).toBe(chamber);
    expect(deprivationChamberOf({ items: [] })).toBe(null);
  });
  it("Размер до 1", () => {
    expect(fitsDeprivationChamber(1)).toBe(true);
    expect(fitsDeprivationChamber(2)).toBe(false);
  });
  it("снимает иммунитет Метки, не Не Чувствует Боли", () => {
    expect(tortureBlocked({ tortureImmune: true })).toBe(true);
    expect(tortureBlocked({ tortureImmune: true }, { chamber: true })).toBe(false);
    expect(tortureBlocked({ feelsNoPain: true }, { chamber: true })).toBe(true);
    expect(tortureBlocked({})).toBe(false);
  });
});
