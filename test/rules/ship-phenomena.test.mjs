// Феномены и буксировка (Книга Пустоты v4, гл. VIII, V5-21).
import { describe, it, expect } from "vitest";
import { environmentMods, crossPhenomenon, towingRounds } from "../../module/rules/ship-phenomena.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";

describe("феномены", () => {
  it("штрафы авгурам, Тихий ход в туманности, буксир Maneuverable (−30)", () => {
    expect(environmentMods({ phenomenon: "asteroids" })).toEqual({ dt: -10, mn: 0, silentRun: 0 });
    expect(environmentMods({ phenomenon: "nebula", towing: true })).toEqual({ dt: -30, mn: -30, silentRun: 30 });
    expect(environmentMods(null)).toEqual({ dt: 0, mn: 0, silentRun: 0 });
  });
  it("проход: астероиды nd5+n, лёд 3d10 при 3+ Провалах, туманность — день за Провал", () => {
    expect(crossPhenomenon("asteroids", { pilot: { success: false, degrees: 4 } }).damageDice).toBe("4d5 + 4");
    expect(crossPhenomenon("asteroids", { pilot: { success: true, degrees: 2 } }).damageDice).toBe(null);
    expect(crossPhenomenon("iceRings", { pilot: { success: false, degrees: 2 }, nav: { success: false, degrees: 1 } })).toEqual({ damageDice: null, delayDays: 1 });
    expect(crossPhenomenon("iceRings", { pilot: { success: false, degrees: 3 }, nav: { success: true, degrees: 1 } }).damageDice).toBe("3d10");
    expect(crossPhenomenon("nebula", { nav: { success: false, degrees: 3 } }).delayDays).toBe(3);
  });
  it("буксировка: срок минус Успехи, не меньше 1 СР", () => {
    expect([towingRounds(7, 2), towingRounds(3, 5)]).toEqual([5, 1]);
  });
  it("окружение доходит до характеристик корабля", () => {
    const system = { crew: { population: 100, morale: 100 }, hullIntegrity: { value: 30, max: 30 } };
    prepareShipDerived([], system, {});
    const dt0 = system.derived.chars.detection, mn0 = system.derived.chars.manoeuvrability;
    prepareShipDerived([], system, { environment: { phenomenon: "nebula", towing: true } });
    expect([system.derived.chars.detection - dt0, system.derived.chars.manoeuvrability - mn0]).toEqual([-30, -30]);
  });
});
