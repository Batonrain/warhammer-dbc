// test/rules/ship-quirks.test.mjs — Предыстория и машинный дух (Книга Пустоты v4).

import { describe, it, expect } from "vitest";
import {
  historyByRoll, spiritByRoll, historyForBuild, rolledProps, SHIP_HISTORIES, SPIRIT_QUIRKS
} from "../../module/rules/ship-quirks.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";
import { SHIP_PROPERTIES } from "../../module/constants/ship-properties.mjs";

describe("таблицы странностей", () => {
  it("1d100 по диапазонам книги: 07 — Реликварий, 08 — Призраки, 76/77 — граница Эксплоратора, 00 — Крестовый поход", () => {
    expect(historyByRoll(7).key).toBe("reliquary");
    expect(historyByRoll(8).key).toBe("haunted");
    expect(historyByRoll(76).key).toBe("explorator");
    expect(historyByRoll(77).key).toBe("pirate");
    expect(historyByRoll(100).key).toBe("crusade");
    expect(SHIP_HISTORIES).toHaveLength(15);
    expect(SPIRIT_QUIRKS).toHaveLength(10);
  });
  it("дух 1d10 и Обстоятельства постройки: 1 — без Предыстории, 9 — Населённый призраками", () => {
    expect(spiritByRoll(10).key).toBe("ancient");
    expect(historyForBuild(1)).toBeNull();
    expect(historyForBuild(9).key).toBe("haunted");
  });
  it("все Свойства строк есть в реестре", () => {
    const keys = [...SHIP_HISTORIES, ...SPIRIT_QUIRKS].flatMap(e => e.props.map(p => p.key));
    expect(keys.filter(k => !SHIP_PROPERTIES[k])).toEqual([]);
  });
  it("кубик в рейтинге бросается: Погребённый — Rugged Hull (−1d5)", () => {
    expect(rolledProps(historyByRoll(85), () => 3)).toEqual([{ key: "ruggedHull", rating: -3 }]);
  });
});

describe("странности действуют на корабль", () => {
  const hull = { type: "shipHull", system: { sp: 0, shipProps: [], hull: { spaceMax: 40, powerGen: 40 }, chars: { speed: 5, manoeuvrability: 10, detection: 10, armour: 18 } } };
  // Целый корабль: без текущей Прочности он считался бы полуразрушенным (MN −10, SPD вдвое).
  const derive = system => { system.hullIntegrity ??= { value: 99 }; prepareShipDerived([hull], system); return system.derived; };
  it("Эксплоратор и Непоколебимый: Обнаружение +10, Скорость −1 −1, Манёвренность −5", () => {
    const d = derive({
      history: { key: "explorator", shipProps: rolledProps(historyByRoll(71), () => 1) },
      spirit:  { key: "unstoppable", shipProps: rolledProps(spiritByRoll(8), () => 1) }
    });
    expect(d.chars).toMatchObject({ detection: 20, speed: 3, manoeuvrability: 5, armour: 18 });
  });
});
