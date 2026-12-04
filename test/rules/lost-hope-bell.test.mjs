// test/rules/lost-hope-bell.test.mjs — Колокол Утраченной Надежды (core стр. 251).
import { describe, it, expect } from "vitest";
import { ringingBellOf, bellsHeard, bellAutoPass, bellMoraleRules, BELL_PENALTY } from "../../module/rules/lost-hope-bell.mjs";

const bell = (quality = "common") => ({ name: "Колокол", system: { quality }, flags: { "warhammer-dbc": { lostHopeBell: true } } });
const nurglite = (items = [], rang = false) => ({ name: "Чумоносец", system: { alignment: "heretic", patronGod: "nurgle" },
  items, flags: { "warhammer-dbc": rang ? { bellRang: true } : {} } });
const guard = { name: "Гвардеец", system: { race: "human" }, items: [] };

describe("Колокол Утраченной Надежды", () => {
  it("звонит только у нурглита", () => {
    expect(ringingBellOf(nurglite([bell()]))).toBeTruthy();
    expect(ringingBellOf({ ...guard, items: [bell()] })).toBe(null);
  });
  it("колокол в рюкзаке (носимый, не надет) не звонит", () => {
    const packed = { ...bell(), system: { quality: "common", worn: "neck", equipped: false } };
    expect(ringingBellOf(nurglite([packed]))).toBe(null);
  });
  it("слышен только после звона (метка bellRang)", () => {
    expect(bellsHeard([nurglite([bell()], false)])).toEqual([]);
    expect(bellsHeard([nurglite([bell()], true)])).toHaveLength(1);
  });
  it("нурглиту — автоуспех, прочим −20, Poor — без штрафа", () => {
    const heard = bellsHeard([nurglite([bell()], true)]);
    expect(bellAutoPass(nurglite(), heard)).toBe(true);
    expect(bellAutoPass(guard, heard)).toBe(false);
    expect(bellMoraleRules(guard, heard)[0].effects[0]).toMatchObject({ target: "morale", value: BELL_PENALTY, auto: true });
    expect(bellMoraleRules(nurglite(), heard)).toEqual([]);
    expect(bellMoraleRules(guard, bellsHeard([nurglite([bell("poor")], true)]))).toEqual([]);
  });
});
