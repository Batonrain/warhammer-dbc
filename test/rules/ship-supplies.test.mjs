// Припасы корабля (Книга Пустоты v4, гл. VIII, V5-15).
import { describe, it, expect } from "vitest";
import { plasmaTankMax, plasmaUse, crewEaters, monthlyConsumption, provisionsMonth, famineDaily,
  weariedSpiritMod, ammoPerCargo, supplyPortMod, shellRarity } from "../../module/rules/ship-supplies.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";
import { parsePassportCrew } from "../../tools/void-hulls-from-book.mjs";

describe("плазма, провиант, боезапас", () => {
  it("бак и расход плазмы; тяжёлые корпуса — вдвое", () => {
    expect([plasmaTankMax("cruiser"), plasmaTankMax("battleship")]).toEqual([3000, 6000]);
    // Корпус важнее поля «Тип»: «Линкоры» при типе «Транспорт» — 6 000, «Крейсеры» при типе «Линкор» — 3 000.
    expect([plasmaTankMax("transport", "Линкоры"), plasmaTankMax("battleship", "Крейсеры")]).toEqual([6000, 3000]);
    expect([plasmaUse("travel", 20), plasmaUse("hardTransit", 11), plasmaUse("warp", 10), plasmaUse("combat", 25), plasmaUse("travel", 20, "grandCruiser")]).toEqual([20, 17, 25, 9, 40]);
  });
  it("Расход: 1 Груз на 5 000 едоков (▲), впроголодь — половина (▲)", () => {
    expect(crewEaters(20000, 90, 3)).toBe(18300);
    expect([monthlyConsumption(18300), monthlyConsumption(18300, true), monthlyConsumption(0)]).toEqual([4, 2, 0]);
  });
  it("месяц пути: склады, потом трюм; урожай; голод; впроголодь", () => {
    expect(provisionsMonth({ storesCargo: 10, storesMax: 24, holdCargo: 5, consumption: 4, harvest: 0 })).toMatchObject({ storesCargo: 6, holdCargo: 5, famine: false, mishap: false });
    expect(provisionsMonth({ storesCargo: 2, storesMax: 24, holdCargo: 1, consumption: 4 })).toMatchObject({ storesCargo: 0, holdCargo: 0, famine: true, mishap: true });
    expect(provisionsMonth({ storesCargo: 23, storesMax: 24, holdCargo: 0, consumption: 2, harvest: 4 })).toMatchObject({ storesCargo: 24, holdCargo: 1 });
    expect(provisionsMonth({ storesCargo: 9, storesMax: 24, consumption: 2, halfRations: true, distillery: true })).toMatchObject({ cmLoss: 1, mishap: true });
    expect(provisionsMonth({ storesCargo: 9, storesMax: 24, consumption: 4, noFood: true })).toMatchObject({ storesCargo: 9 });
    expect(famineDaily(3)).toEqual({ cp: 3, cm: 6 });
    expect([weariedSpiritMod(1), weariedSpiritMod(4)]).toEqual([20, -10]);
  });
  it("боезапас и закупка", () => {
    expect([ammoPerCargo("macrobattery").amount, ammoPerCargo("torpedo").amount, ammoPerCargo("nova").amount, ammoPerCargo("lance")]).toEqual([50, 4, 5, null]);
    expect([supplyPortMod("forge", "plasma"), supplyPortMod("agri", "provisions"), supplyPortMod("feral", "shells"), supplyPortMod("civilised", "squadron")]).toEqual([20, 20, null, null]);
    expect(shellRarity(3)).toBe(1);
  });
  it("экипаж корпуса из паспорта книги", () => {
    expect(parsePassportCrew("<p>Масса: 9 мегатонн | Экипаж:    20 000   (прибл.)   Ускорение: 1.6 G</p>")).toBe(20000);
  });
});

describe("припасы на корабле", () => {
  const hull = { type: "shipHull", system: { sp: 0, shipProps: [], hull: { spaceMax: 40, powerGen: 40, hullIntegrity: 30, crew: 20000 }, chars: { speed: 6, manoeuvrability: 20, detection: 20, armour: 18 } } };
  const farm = { type: "component", system: { kind: "supplemental", power: 0, space: 0, sp: 0, shipProps: [{ key: "harvest", rating: 2 }], status: "intact" } };
  const derive = (extra = {}, items = [hull]) => { const s = { hullIntegrity: { value: 30, max: 30 }, crew: { population: 100, morale: 100 }, shipType: "cruiser", ...extra }; prepareShipDerived(items, s); return s.derived; };
  it("полный бак по умолчанию; пустой — «на плазменных парах»", () => {
    expect(derive().plasma).toMatchObject({ value: 3000, max: 3000, fumes: false });
    const d = derive({ plasma: { value: 0 } });
    expect(d.plasma.fumes).toBe(true);
    expect(d.chars).toMatchObject({ speed: 1, hdw: 1, manoeuvrability: 10 });
  });
  it("пустой бак гасит энергию: узлы Обесточены, бонусы сняты, минусы остаются", () => {
    const augur = { type: "component", system: { kind: "augur", power: 5, space: 1, sp: 0, shipProps: [], status: "intact", modChar: "detection", modValue: 10 } };
    const heavy = { type: "component", system: { kind: "supplemental", power: 2, space: 1, sp: 0, shipProps: [], status: "intact", modChar: "manoeuvrability", modValue: -5 } };
    const full = derive({}, [hull, augur, heavy]);
    expect([full.power.generated, full.power.used, full.power.fumes, augur.system.unpowered]).toEqual([40, 7, false, false]);
    const d = derive({ plasma: { value: 0 } }, [hull, augur, heavy]);
    expect(d.power).toMatchObject({ generated: 0, used: 0, fumes: true });
    // Авгуры получают остатки энергии (не Обесточены), прочие потребители — Обесточены.
    expect([augur.system.unpowered, heavy.system.unpowered]).toEqual([false, true]);
    expect([d.chars.detection, d.chars.manoeuvrability, d.overBudget]).toEqual([full.chars.detection - 10, full.chars.manoeuvrability - 10, false]);
  });
  it("Расход провианта и урожай рабочих узлов", () => {
    expect(derive({ crew: { population: 50, morale: 100 } }).supplies).toMatchObject({ fullConsumption: 4, consumption: 2, harvest: 0 });
    expect(derive({}, [hull, farm]).supplies.harvest).toBe(2);
    expect(derive({}, [hull, { ...farm, system: { ...farm.system, status: "damaged" } }]).supplies.harvest).toBe(0);
  });
});
