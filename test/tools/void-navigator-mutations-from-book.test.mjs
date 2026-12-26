// test/tools/void-navigator-mutations-from-book.test.mjs — мутации навигаторов (Книга Пустоты v4, гл. X).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readMutations, mutationSystem, mechanicsOf, readPack, MECH } from "../../tools/void-navigator-mutations-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const rows = readMutations(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));
const traitIds = new Set(fs.readdirSync(path.join(ROOT, "packs-src/traits"), { recursive: true })
  .filter(f => f.endsWith(".json")).map(f => f.slice(-21, -5)));

describe("мутации навигаторов", () => {
  it("13 строк покрывают 01–00 без дыр; у каждой есть запись карты", () => {
    expect(rows.map(r => r.start)).toEqual([1, 16, 31, 46, 56, 61, 66, 71, 76, 81, 86, 91, 96]);
    expect(rows.every(r => MECH[r.start])).toBe(true);
  });
  it("Черты Механики ведут на существующие Черты пака", () => {
    const uuids = rows.flatMap(r => mechanicsOf(r)[0]?.entries ?? []).filter(e => e.kind === "trait").map(e => e.sourceUuid.split(".").pop());
    expect(uuids.length).toBeGreaterThan(0);
    expect(uuids.filter(id => !traitIds.has(id))).toEqual([]);
  });
  it("пак совпадает с книгой и картой", () => {
    const pack = readPack().map(e => e.doc);
    expect(pack).toHaveLength(13);
    const wrong = rows.filter(r => {
      const d = pack.find(x => x.name === r.name);
      return !d || JSON.stringify(mutationSystem(r, d.system)) !== JSON.stringify(d.system)
        || JSON.stringify(d.flags["warhammer-dbc"].mechanics) !== JSON.stringify(mechanicsOf(r));
    }).map(r => r.name);
    expect(wrong).toEqual([]);
  });
});
