// test/rules/tool-auras.test.mjs — Нуль Жезл и Стаммер (инструменты, core стр. 261).
import { describe, it, expect } from "vitest";
import { toolAuraRules, nullRodHeld, stummerHearing } from "../../module/rules/tool-auras.mjs";

const NS = "warhammer-dbc";
const rod = (on = true, extra = {}) => ({ name: "Нуль Жезл", flags: { [NS]: { nullRod: true, nullRodOn: on, ...extra } } });
const stummer = (q = "common") => ({ name: "Стаммер", system: { quality: q }, flags: { [NS]: { stummer: true, stummerOn: true } } });
const psyker = { name: "Псайкер", system: { psyker: { rating: 3 } }, items: [] };
const mundane = { name: "Солдат", system: {}, items: [] };
const holder = items => ({ name: "Носитель", system: {}, items });

describe("Нуль Жезл", () => {
  it("включённый: псайкеру в 10 м психотест −30, прочие тесты −10", () => {
    const src = [{ actor: psyker, distance: 0 }, { actor: holder([rod()]), distance: 10 }];
    expect(toolAuraRules(psyker, src, { kind: "power" })[0].effects[0]).toMatchObject({ target: "power", value: -30 });
    expect(toolAuraRules(psyker, src, { kind: "skill" })[0].effects[0]).toMatchObject({ target: "all", value: -10 });
  });
  it("не псайкеру, дальше 10 м или выключенный — ничего", () => {
    expect(toolAuraRules(mundane, [{ actor: holder([rod()]), distance: 1 }], { kind: "skill" })).toEqual([]);
    expect(toolAuraRules(psyker, [{ actor: holder([rod()]), distance: 11 }], { kind: "power" })).toEqual([]);
    expect(toolAuraRules(psyker, [{ actor: holder([rod(false)]), distance: 1 }], { kind: "power" })).toEqual([]);
  });
  it("в руках (включён или heldHand) — манифестировать нельзя", () => {
    expect(nullRodHeld(holder([rod(true)]))).toBeTruthy();
    expect(nullRodHeld(holder([rod(false, { heldHand: "right" })]))).toBeTruthy();
    expect(nullRodHeld(holder([rod(false)]))).toBe(null);
  });
});

describe("Стаммер", () => {
  it("в 30 м: Скрытность +20, слух −20 (Poor −40, Good −10); сильнейший из нескольких", () => {
    const r = toolAuraRules(mundane, [{ actor: holder([stummer()]), distance: 30 }]);
    expect(r[0].effects[0]).toMatchObject({ target: "skill:stealth", value: 20 });
    expect(r[1]).toMatchObject({ when: { testSense: ["hearing"] } });
    expect(r[1].effects[0].value).toBe(-20);
    expect(stummerHearing(stummer("poor"))).toBe(-40);
    expect(stummerHearing(stummer("good"))).toBe(-10);
    const two = toolAuraRules(mundane, [{ actor: holder([stummer("good")]), distance: 1 }, { actor: holder([stummer("poor")]), distance: 1 }]);
    expect(two[1].effects[0].value).toBe(-40);
    expect(toolAuraRules(mundane, [{ actor: holder([stummer()]), distance: 31 }])).toEqual([]);
  });
});
