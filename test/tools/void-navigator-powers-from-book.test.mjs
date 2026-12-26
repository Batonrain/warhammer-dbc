// test/tools/void-navigator-powers-from-book.test.mjs — силы навигатора (Книга Пустоты v4, гл. X).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readPowers, powerSystem, parseTest, readPack } from "../../tools/void-navigator-powers-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const rows = readPowers(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));

describe("силы навигатора Книги Пустоты v4", () => {
  it("тест силы: характеристика, модификатор, встречный", () => {
    expect(parseTest("W +0 vs W +0")).toEqual({ testChar: "wp", testMod: 0, opposed: true });
    expect(parseTest("P +0/−10/−30")).toEqual({ testChar: "per", testMod: 0, opposed: false });
    expect(parseTest("Psyniscience ( P ) −10")).toEqual({ testChar: "per", testMod: -10, opposed: false });
  });
  it("25 сил; Дурной глаз — 150 xp, полное действие, без поддержания, встречный W", () => {
    expect(rows).toHaveLength(25);
    expect(rows.find(r => r.en === "Evil Eye")).toMatchObject({ xpCost: 150, action: "full", sustainable: false, testChar: "wp", opposed: true });
  });
  it("в паке каждая сила книги — navigatorPower с данными книги", () => {
    const pack = readPack().map(e => e.doc);
    expect(pack).toHaveLength(25);
    const wrong = rows.filter(r => {
      const d = pack.find(x => x.name.split(" / ")[0] === r.en);
      return !d || d.type !== "navigatorPower" || JSON.stringify(powerSystem(r, d.system)) !== JSON.stringify(d.system);
    }).map(r => r.en);
    expect(wrong).toEqual([]);
  });
});
