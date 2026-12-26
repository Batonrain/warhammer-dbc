// test/tools/void-hulls-from-book.test.mjs
//
// Генератор корпусов по таблицам Книги Пустоты v4: разбор Свойств и то, что
// пак совпадает с книгой (прогон генератора ничего бы не поменял).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { splitProps, parseProp, readBook, hullSystem, CLASS_DIRS, ruName } from "../../tools/void-hulls-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

describe("разбор Свойств корпуса", () => {
  it("запятые в скобках не делят Свойство", () => {
    expect(splitProps("In-build (Главный грузовой трюм, 1/2), Thrust (+1)"))
      .toEqual(["In-build (Главный грузовой трюм, 1/2)", "Thrust (+1)"]);
    expect(splitProps("Нет")).toEqual([]);
  });
  it("рейтинг со знаком минус-тире, второй рейтинг через «/», текст у In-build", () => {
    expect(parseProp("Armored (−3)")).toEqual({ key: "armored", rating: -3 });
    expect(parseProp("Void Shadow (−10/−10)")).toEqual({ key: "voidShadow", rating: -10, rating2: -10 });
    expect(parseProp("In-build (Главный грузовой трюм, 1/2)")).toEqual({ key: "inbuild", rating: "Главный грузовой трюм, 1/2" });
    expect(parseProp("Dreadnought")).toEqual({ key: "dreadnought" });
  });
  it("Свойство без записи в реестре — null (остаётся текстом в Аспектах)", () => {
    expect(parseProp("Совсем Неизвестное (5)")).toBeNull();
  });
});

describe("корпуса пака совпадают с таблицами книги", () => {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  const { rows } = readBook(book);
  const norm = s => String(s).toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]/g, "");
  const cache = new Map();
  const docs = dir => cache.get(dir) ?? cache.set(dir, readDocs(dir)).get(dir);
  const readDocs = dir => fs.readdirSync(path.join(ROOT, "packs-src/ship-components/Корпуса", dir))
    .filter(f => f.endsWith(".json") && !f.startsWith("_"))
    .map(f => JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/ship-components/Корпуса", dir, f), "utf8")));

  it("180 строк в восьми таблицах", () => {
    expect(rows).toHaveLength(180);
    expect(new Set(rows.map(r => r.cls))).toEqual(new Set(Object.keys(CLASS_DIRS)));
  });

  it("числа и Свойства каждого корпуса — как в его строке таблицы", () => {
    const wrong = [];
    const alias = { "Ударный крейсер": "Ударный крейсер астартес", "Боевая баржа": "Боевая баржа астартес" };
    for (const row of rows) {
      const want = norm(alias[row["Класс"]] ?? row["Класс"]);
      const doc = docs(CLASS_DIRS[row.cls]).find(d => norm(ruName(d.name)) === want);
      if (!doc) { wrong.push(`нет в паке: ${row.cls}/${row["Класс"]}`); continue; }
      const exp = hullSystem(row, doc.system);
      if (JSON.stringify(exp) !== JSON.stringify(doc.system)) wrong.push(`${row.cls}/${row["Класс"]}`);
    }
    expect(wrong).toEqual([]);
  });

  it("табличный HDW каждого корпуса = ⌈SPD/2⌉ + 3 + Thrust (формула расчёта корабля)", () => {
    const all = Object.values(CLASS_DIRS).flatMap(docs);
    expect(all).toHaveLength(180);
    const thrust = s => s.shipProps.filter(p => p.key === "thrust").reduce((a, p) => a + (Number(p.rating) || 0), 0);
    expect(all.filter(d => Math.ceil(d.system.chars.speed / 2) + 3 + thrust(d.system) !== d.system.chars.hdw).map(d => d.name)).toEqual([]);
  });
});
