// test/tools/void-rituals-from-book.test.mjs — ритуалы Книги Пустоты v4 (гл. XIV).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readRituals, ritualSystem, parseTests, failureKindOf, readPack } from "../../tools/void-rituals-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const rows = readRituals(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));

describe("ритуалы Книги Пустоты v4", () => {
  it("тесты из текста: навык, специализация, характеристика, модификатор; общий «с −60»", () => {
    expect(parseTests("проходит тест Forbidden Lore (Warp)(I) −10 или Forbidden Lore (Heresy)(W) −20")).toEqual([
      { scope: "group", key: "forbiddenLore", specialty: "Warp", char: "int", mod: -10, label: "" },
      { scope: "group", key: "forbiddenLore", specialty: "Heresy", char: "wp", mod: -20, label: "" }]);
    expect(parseTests("тест Forbidden Lore (Warp)(I) или Forbidden Lore (Heresy)(W) с −60").map(p => p.mod)).toEqual([-60, -60]);
  });
  it("вид Цены Ошибки по тексту", () => {
    expect(failureKindOf("сделайте бросок по Таблице Отвращения варпа")).toBe("aversion");
    expect(failureKindOf("автоматический бросок по Таблице Варп-Прорывов")).toBe("peril");
    expect(failureKindOf("все участники получают 1d5 Порчи")).toBe("custom");
  });
  it("12 ритуалов; Ритуал Очищения — Запись 1, пять путей броска, своя Цена Ошибки", () => {
    expect(rows).toHaveLength(12);
    const s = ritualSystem(rows.find(r => r.name === "Ритуал Очищения"));
    expect(s).toMatchObject({ record: 1, assistMin: 0, assistMax: 4, failureKind: "custom", testSpecialty: "Mechanicum", testChar: "wp", testMod: -30 });
    expect(s.rollPaths).toHaveLength(4);
  });
  it("пак совпадает с книгой", () => {
    const pack = readPack().map(e => e.doc);
    expect(pack).toHaveLength(12);
    const wrong = rows.filter(r => { const d = pack.find(x => x.name === r.name);
      return !d || JSON.stringify(ritualSystem(r, d.system)) !== JSON.stringify(d.system); }).map(r => r.name);
    expect(wrong).toEqual([]);
  });
});
