// Два магазина Комби-/Шторм-Болтера (core стр. 171, макет одобрен 25.12).
import { describe, it, expect } from "vitest";
import { hasTwinMagazines, twinMagView, switchMagazinePatch } from "../../module/rules/twin-magazine.mjs";

const w = (name, extra = {}) => ({ type: "weapon", name, flags: {}, system: { magazineCur: 10, magazineMax: 24, profiles: [], ...extra } });

describe("Два магазина", () => {
  it("ручные Комби- и Шторм-Болтер — да; орудие техники, обычный болтер, заменённый ствол — нет", () => {
    expect(hasTwinMagazines(w("Combi-Bolter / Комби-Болтер"))).toBe(true);
    expect(hasTwinMagazines(w("Storm Bolter / Шторм Болтер"))).toBe(true);
    expect(hasTwinMagazines(w("Bolter / Болтер"))).toBe(false);
    expect(hasTwinMagazines(w("Combi-Bolter / Комби-Болтер", { vehicleMount: { isMounted: true } }))).toBe(false);
    expect(hasTwinMagazines(w("Combi-Bolter / Комби-Болтер", { profiles: [{ integratedModId: "barrelSwap" }] }))).toBe(false);
  });

  it("новое оружие: Л активен с текущим, П полон", () => {
    expect(twinMagView(w("Combi-Bolter"))).toEqual([
      { key: "L", label: "Л", max: 24, active: true, cur: 10 },
      { key: "R", label: "П", max: 24, active: false, cur: 24 }]);
  });

  it("смена — обмен; вторая смена возвращает обратно", () => {
    const a = w("Combi-Bolter");
    const p1 = switchMagazinePatch(a);
    expect(p1["system.magazineCur"]).toBe(24);
    expect(p1["flags.warhammer-dbc.twinMag"]).toEqual({ active: "R", other: 10 });
    const b = { ...a, flags: { "warhammer-dbc": { twinMag: p1["flags.warhammer-dbc.twinMag"] } }, system: { ...a.system, magazineCur: 3 } };
    expect(twinMagView(b).map(m => [m.label, m.cur, m.active])).toEqual([["Л", 10, false], ["П", 3, true]]);
    expect(switchMagazinePatch(b)).toEqual({ "system.magazineCur": 10, "flags.warhammer-dbc.twinMag": { active: "L", other: 3 } });
  });
});
