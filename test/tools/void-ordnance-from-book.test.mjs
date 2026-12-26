// test/tools/void-ordnance-from-book.test.mjs — снаряды нова-орудия, боеголовки, системы наведения (Книга Пустоты v4, гл. XIII).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readOrdnance, cargoSystem, nameOf, readDir, MATCH } from "../../tools/void-ordnance-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const sections = readOrdnance(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));

describe("снаряжение кораблей Книги Пустоты v4", () => {
  it("7 снарядов нова-орудия, 14 боеголовок, 4 системы наведения", () => {
    expect(sections.map(s => s.list.length)).toEqual([7, 14, 4]);
  });
  it("Мельта-боеголовка: урон, крит, редкость из таблицы", () => {
    const { sec, list } = sections[1];
    const s = cargoSystem(sec, list.find(i => i.en === "Melta Torpedo"));
    expect(s.rarity).toBe(3);
    expect(s.description).toContain("Урон 2d10+15 · Крит 9 · RNG 60 ПЕ · Terminal Penetration (4)");
  });
  it("в паке каждая строка книги — с её данными; прежние _id сохранены", () => {
    const wrong = [];
    for (const { sec, list } of sections) {
      const pack = readDir(sec.dir).map(e => e.doc);
      for (const it of list) {
        const d = pack.find(x => x.name === nameOf(sec, it));
        if (!d || JSON.stringify(cargoSystem(sec, it, d.system)) !== JSON.stringify(d.system)
          || (pack.some(x => x._id === MATCH[it.en]) && d._id !== MATCH[it.en])) wrong.push(it.en);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("пси-маяк, карты варп-маршрутов, Двойной Трон — по v4", () => {
  it("текст и редкость главы XIII; у маяка High Spirit (−1), не Low Spirit", () => {
    const docs = ["Корабельное", "Мистическое", "Стационарное"].flatMap(d => readDir(d).map(e => e.doc))
      .filter(d => /Psi-Beacon|Warp-Route Charts|Double Throne/.test(d.name));
    expect(docs.map(d => [d.system.rarity, d.system.bookSource.startsWith("DoomBC — Книга Пустоты, Глава XIII")]))
      .toEqual(expect.arrayContaining([[4, true], [1, true], [3, true]]));
    expect(docs.find(d => /Psi-Beacon/.test(d.name)).system.description).toContain("High Spirit (−1)");
  });
});
