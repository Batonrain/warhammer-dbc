// test/tools/void-small-craft-from-book.test.mjs
//
// Малые суда по «Таблице Судов эскадрилий» (Книга Пустоты v4, глава V):
// разбор строк и то, что пак совпадает с таблицей.

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readCraft, craftSystem, kindOf } from "../../tools/void-small-craft-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DIR = path.join(ROOT, "packs-src/ship-components/Малые_суда");
const rows = readCraft(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));

describe("таблица судов эскадрилий", () => {
  it("17 судов восьми фракций", () => {
    expect(rows).toHaveLength(17);
    expect(new Set(rows.map(r => r.faction)).size).toBe(8);
  });
  it("Многоцелевое судно: второй SR и вид — первый из Multipurpose Craft", () => {
    const manta = rows.find(r => r.name === "Бомбардировщик «Манта»");
    expect(craftSystem(manta)).toMatchObject({ craftKind: "bomber", cr: 6, crAlt: 10, spd: 6, squadronSize: 4, faction: "Тау" });
  });
  it("вид судна по названию, включая орочье написание", () => {
    expect(kindOf("перехватчик «Фурия»")).toBe("fighter");
    expect(kindOf("Штурмавыи лодки")).toBe("assaultBoat");
    expect(kindOf("абордажный баркас круутов")).toBe("assaultBoat");
  });
});

describe("малые суда пака совпадают с таблицей", () => {
  const docs = fs.readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "_Folder.json")
    .map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
  it("каждое судно таблицы — предмет smallCraft с её числами", () => {
    expect(docs).toHaveLength(17);
    const wrong = rows.filter(r => {
      const d = docs.find(x => x.name === r.name);
      return !d || d.type !== "smallCraft" || JSON.stringify(craftSystem(r, d.system)) !== JSON.stringify(d.system);
    }).map(r => r.name);
    expect(wrong).toEqual([]);
  });
});
