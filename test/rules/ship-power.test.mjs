// Распределение энергии, Запас мощности и Прочность щитов (Книга Пустоты v4, гл. V, V5-3/V5-4).
import { describe, it, expect } from "vitest";
import { powerModeProps, powerReserveSpeed, shieldsAvailable, shieldsAfterAbsorb, shieldsTurnStart, shieldsReset } from "../../module/rules/ship-power.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";

const hull = { type: "shipHull", system: { sp: 0, shipProps: [], hull: { spaceMax: 40, powerGen: 40 }, chars: { speed: 5, manoeuvrability: 20, voidShields: 2, armour: 18 } } };
const gun = { id: "gun1", type: "component", system: { kind: "weapon", sp: 0, power: 4, space: 0, shipProps: [] } };
const derive = (system, items = [hull, gun], opts) => { prepareShipDerived(items, system, opts); return system.derived; };

describe("Распределение энергии", () => {
  it("Двигатели: SPD +1, VS −1; без щитов вместо VS — Манёвренность −5", () => {
    const d = derive({ powerMode: "engines" });
    expect(d.chars.speed).toBe(6);
    expect(d.voidShieldsBase).toBe(1);
    expect(powerModeProps("engines", { hasShields: false }).props).toContainEqual({ key: "maneuverable", rating: -5 });
  });
  it("Щиты: VS +1, SPD −1; Орудия: SPD −1 и Aimer +5 только выбранному орудию", () => {
    const sh = derive({ powerMode: "shields" });
    expect([sh.chars.speed, sh.voidShieldsBase]).toEqual([4, 3]);
    const g = derive({ powerMode: "guns", powerGun: "gun1" });
    expect([g.chars.speed, g.powerGun, g.powerGunAimer, g.aimer]).toEqual([4, "gun1", 5, 0]);
  });
  it("«Медленный и гниющий» не даёт выбрать Двигатели", () => {
    const d = derive({ powerMode: "engines", distortions: [{ name: "Касание богов", submut: "Медленный и гниющий" }] });   // запись листа корабля
    expect([d.powerMode, d.chars.speed]).toEqual(["even", 5]);
    expect(d.powerBlocked).toMatch(/Медленный/);
  });
  it("на плазменных парах Двигатели и Орудия не выбрать", () => {
    for (const mode of ["engines", "guns"]) expect(powerModeProps(mode, { fumes: true })).toMatchObject({ mode: "even", props: [] });
    expect(powerModeProps("shields", { fumes: true }).mode).toBe("shields");
  });
  it("Запас мощности: 10% свободно — +1 SPD, 20% — +2, только при включённой настройке", () => {
    expect([powerReserveSpeed(3, 40), powerReserveSpeed(4, 40), powerReserveSpeed(8, 40), powerReserveSpeed(5, 0)]).toEqual([0, 1, 2, 0]);
    expect(derive({}, [hull, gun], { powerReserve: true }).chars.speed).toBe(5 + 2);   // свободно 36 из 40
    expect(derive({}).chars.speed).toBe(5);
  });
});

describe("Прочность щитов", () => {
  it("погашенные попадания снимают щиты; на нуле — схлопнулись", () => {
    expect(shieldsAfterAbsorb({ shieldsSpent: 0 }, 3, 1)).toEqual({ "system.shieldsSpent": 1 });
    expect(shieldsAfterAbsorb({ shieldsSpent: 1 }, 3, 2)).toEqual({ "system.shieldsSpent": 0, "system.voidShieldsDown": true });
  });
  it("после схлопывания в начале СХ поднимается половина VS (вверх), затем снова полный", () => {
    const half = shieldsTurnStart({ voidShieldsDown: true, shieldsSpent: 0 });
    expect(half).toEqual({ "system.shieldsSpent": 0, "system.shieldsHalf": true, "system.voidShieldsDown": false });
    expect(shieldsAvailable(3, { half: true })).toBe(2);
    expect(shieldsTurnStart({ voidShieldsDown: false, shieldsHalf: true })["system.shieldsHalf"]).toBe(false);
  });
  it("подняли вручную или бой кончился — сбрасываются и погашенные, и половина", () => {
    expect(shieldsReset({ shieldsSpent: 1 })).toEqual({ "system.shieldsSpent": 0, "system.shieldsHalf": false, "system.voidShieldsDown": false });
    expect(shieldsReset({ shieldsSpent: 0 })).toBeNull();
  });
  it("в производных: поднято = VS − погашено, 0 при схлопнутых", () => {
    expect(derive({ shieldsSpent: 1 }).chars.voidShields).toBe(1);
    expect(derive({ voidShieldsDown: true }).chars.voidShields).toBe(0);
    expect(derive({ shieldsHalf: true, powerMode: "shields" }).chars.voidShields).toBe(2);
  });
});
