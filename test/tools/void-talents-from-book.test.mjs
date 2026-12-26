// test/tools/void-talents-from-book.test.mjs — таланты гл. XII Книги Пустоты v4 и пак.

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readTalents, readPack, talentSystem } from "../../tools/void-talents-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const rows = readTalents(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));
const en = name => String(name).split("/")[0].trim().toLowerCase().replace(/[’']/g, "'");

describe("таланты Книги Пустоты v4", () => {
  it("76 талантов в шести разделах; Дело Фактотума — ступень 2, Абордажник — Кхорн, F и Off", () => {
    expect(rows).toHaveLength(76);
    expect(new Set(rows.map(r => r.section)).size).toBe(6);
    expect(rows.find(r => r.en === "The Factotum Case").tier).toBe(2);
    expect(rows.find(r => r.en === "Boarder")).toMatchObject({ god: "Кхорн", aptitudes: ["fel", "offence"] });
  });
  it("каждый талант книги есть в паке ровно с данными книги; лишних нет", () => {
    const pack = readPack().map(e => e.doc);
    const wrong = rows.filter(r => {
      const d = pack.find(x => en(x.name) === en(r.en));
      return !d || JSON.stringify(talentSystem(r, d.system)) !== JSON.stringify(d.system);
    }).map(r => r.en);
    expect(wrong).toEqual([]);
    expect(pack.filter(d => !rows.some(r => en(d.name) === en(r.en))).map(d => d.name)).toEqual([]);
  });
});
