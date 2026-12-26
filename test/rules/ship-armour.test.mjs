// Броня корабля по сторонам и сторона попадания (Книга Пустоты v4, гл. V, V5-1/V5-2).
import { describe, it, expect } from "vitest";
import { armourBySide, shipFaction, hitSide, sideArmourFor } from "../../module/rules/ship-armour.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";
import { parseShipProps } from "../../module/constants/ship-components.mjs";

describe("таблица Брони по сторонам", () => {
  it("имперский крейсер: Нос +2, Корма −3, Киль −1", () => {
    expect(armourBySide(20, { faction: "imperial", shipType: "cruiser" }))
      .toEqual({ prow: 22, sides: 20, stern: 17, dorsal: 20, keel: 19 });
  });
  it("имперский фрегат без бонуса Носа; орки +3; некроны без штрафа Кормы", () => {
    expect(armourBySide(18, { faction: "imperial", shipType: "frigate" }).prow).toBe(18);
    expect(armourBySide(18, { faction: "ork", shipType: "frigate" }).prow).toBe(21);
    expect(armourBySide(18, { faction: "necron" }).stern).toBe(18);
  });
  it("фракция — по «Происхождению»; Хаос считается «прочими»", () => {
    expect(["Империум", "Орки", "Некроны", "Хаос", ""].map(shipFaction))
      .toEqual(["imperial", "ork", "necron", "other", "other"]);
  });
});

describe("плашка «Фракция» листа", () => {
  it("без «Происхождения» имперский крейсер получает +2 Носа по фракции", () => {
    const hull = { type: "shipHull", system: { sp: 0, shipProps: [], hull: { spaceMax: 40, powerGen: 40 }, chars: { armour: 20 } } };
    const system = { origin: "", shipType: "cruiser" };
    prepareShipDerived([hull, { type: "faction", name: "Имперский Флот" }], system);
    expect(system.derived.armourSides.prow).toBe(22);
  });
});

describe("Armored (±X; сторона) — только своей стороне", () => {
  it("парсер узла помнит сторону и не пишет памятку", () => {
    expect(parseShipProps("Armored (+2; нос)")).toEqual({ shipProps: [{ key: "armored", rating: 2, side: "prow" }], notes: [] });
  });
  it("в производных: Нос +2 и бонус Носа складываются, Борта не меняются", () => {
    const hull = { type: "shipHull", system: { sp: 0, shipProps: [], hull: { spaceMax: 40, powerGen: 40 }, chars: { armour: 20 } } };
    const node = { type: "component", system: { sp: 0, power: 0, space: 0, shipProps: [{ key: "armored", rating: 2, side: "prow" }] } };
    const system = { origin: "Империум", shipType: "cruiser" };
    prepareShipDerived([hull, node], system);
    expect(system.derived.chars.armour).toBe(20);
    expect(system.derived.armourSides).toMatchObject({ prow: 24, sides: 20 });
  });
});

describe("сторона попадания", () => {
  // rotation 0 — токен смотрит на юг (вниз, +y).
  const T = { x: 0, y: 0 };
  it("спереди — Нос, сзади — Корма, сбоку и ровно на границе — Борта", () => {
    expect(hitSide(T, 0, { x: 0, y: 100 })).toBe("prow");
    expect(hitSide(T, 0, { x: 0, y: -100 })).toBe("stern");
    expect(hitSide(T, 0, { x: 100, y: 0 })).toBe("sides");
    expect(hitSide(T, 0, { x: 100, y: 100 })).toBe("sides");
  });
  it("диалог: броня обращённой стороны; торпеда выбирает слабейшую из своей стороны, Хребта и Киля", () => {
    const tgt = { system: { derived: { chars: { armour: 20 }, armourSides: { prow: 22, sides: 20, stern: 17, dorsal: 20, keel: 19 } } } };
    const tok = { center: T, document: { rotation: 0 } };
    const front = { center: { x: 0, y: 100 } };
    expect(sideArmourFor(tgt, tok, front)).toEqual({ side: "prow", arm: 22 });
    expect(sideArmourFor(tgt, tok, front, { choose: ["dorsal", "keel"] })).toEqual({ side: "keel", arm: 19 });
    expect(sideArmourFor(tgt, tok, null)).toEqual({ side: "sides", arm: 20 });
  });
});
