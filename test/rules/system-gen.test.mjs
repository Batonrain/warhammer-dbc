// Генератор системы по Книге Пустоты v4, гл. XV (V6-4).
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { buildVoidSystemTables } from "../../tools/void-system-tables-from-book.mjs";
import { VOID_SYSTEM_TABLES } from "../../module/constants/void-system-tables.mjs";
import { rollSystemFeatures, rollStars, zoneStrengths, zoneElementCount, rollZoneElement, starHosts,
  classExtras, featureComposition, elementDetails } from "../../module/rules/system-gen.mjs";

/** Кубики по очереди: каждый вызов dN берёт следующее число. */
const dice = (...seq) => () => seq.shift();

describe("таблицы гл. XV = книга", () => {
  it("сторож: константы совпадают с книгой", () => {
    const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
    expect(VOID_SYSTEM_TABLES).toEqual(buildVoidSystemTables(book));
  });
});

describe("звёзды и зоны", () => {
  it("особенности: 1d5 −2 (минимум 1), дубли перебрасываются", () => {
    expect(rollSystemFeatures(dice(1, 3))).toEqual(["haven"]);
    expect(rollSystemFeatures(dice(4, 10, 10, 1))).toEqual(["warpTurbulence", "bountiful"]);
  });
  it("число, тип, класс; главная — самая мощная", () => {
    expect(rollStars(dice(50, 6, 1))).toEqual({ stars: [{ type: "luminous", cls: "yellowDwarf" }], arrangement: "" });
    // двойная, у каждой свой тип: тусклая, затем мощная; расположение 6 — Широкая пара
    const r = rollStars(dice(80, 9, 8, 7, 1, 9, 6));
    expect(r.stars.map(s => s.cls)).toEqual(["supergiant", "redGiant"]);
    expect(r.arrangement).toBe("Широкая пара");
  });
  it("сила зон: тип, затем класс", () => {
    expect(zoneStrengths({ type: "mighty", cls: "blueGiant" })).toEqual({ innerCauldron: "strong", primaryBiosphere: "weak", outerReaches: "normal" });
    expect(zoneStrengths({ type: "anomalous", cls: "blackHole" }).primaryBiosphere).toBe("none");
  });
  it("число элементов зоны", () => {
    expect([zoneElementCount("normal", dice(3)), zoneElementCount("strong", dice(3)), zoneElementCount("weak", dice(2)),
      zoneElementCount("none", dice(3)), zoneElementCount("normal", dice(3), { density: "rich", mod: -2 })]).toEqual([3, 5, 1, 0, 3]);
  });
  it("элементы по зонам и кратные звёзды", () => {
    expect([rollZoneElement("innerCauldron", dice(80)), rollZoneElement("outerReaches", dice(19)), rollZoneElement("primaryBiosphere", dice(5))])
      .toEqual(["radiationField", "arkShip", null]);
    const s = { type: "luminous", cls: "yellowDwarf" };
    const h = starHosts([s, s, s], "Тройка");
    expect(h.map(x => [x.stars, x.zones.primaryBiosphere?.mod ?? null])).toEqual([[[0], 0], [[1], -2], [[2], null]]);
  });
  it("добавки класса и особенностей, подробности элемента", () => {
    expect(classExtras("protostar", dice(2)).add).toEqual(["dustCloud", "dustCloud"]);
    expect(featureComposition(["haven", "stellarAnomaly"]).add).toHaveLength(3);
    expect(elementDetails("navBuoy", dice(3))).toContain("ловушка");
  });
});
