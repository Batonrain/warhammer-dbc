// Встречи в пути (Книга Пустоты v4, гл. VIII, V5-14): данные равны книге, броски разбираются.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { VOID_ENCOUNTERS } from "../../module/constants/void-encounters.mjs";
import { buildVoidEncounters } from "../../tools/void-encounters-from-book.mjs";
import { parseRollRange } from "../../module/rules/book-tables.mjs";
import { resolveEncounter } from "../../module/combat/ship-encounter.mjs";

const covers = (t, max) => Array.from({ length: max }, (_, i) => i + 1).every(n => t.rows.some(r => n >= r.lo && n <= r.hi));

describe("встречи в пути", () => {
  it("данные совпадают с книгой (перегенерировать: node tools/void-encounters-from-book.mjs)", () => {
    const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
    expect(VOID_ENCOUNTERS).toEqual(JSON.parse(JSON.stringify(buildVoidEncounters(book))));
  });
  it("таблицы покрывают весь бросок, у каждой встречи есть Признаки и Суть", () => {
    expect(covers(VOID_ENCOUNTERS.kinds, 100)).toBe(true);
    expect(covers(VOID_ENCOUNTERS.complications, 10)).toBe(true);
    for (const r of VOID_ENCOUNTERS.kinds.rows.filter(r => r.text !== "На выбор МИ")) {
      const d = VOID_ENCOUNTERS.details[r.text];
      expect(d && covers(d.signs, 10) && covers(d.essence, 10), r.text).toBe(true);
    }
  });
  it("диапазоны бросков: 00 = 100", () => {
    expect([parseRollRange("91–00"), parseRollRange("7")]).toEqual([{ lo: 91, hi: 100 }, { lo: 7, hi: 7 }]);
  });
  it("разбор бросков: осложнение только при 1–4", () => {
    const e = resolveEncounter({ kindRoll: 3, signsRoll: 7, essenceRoll: 1, complicationCheck: 4, complicationRoll: 1 });
    expect(e.kind).toBe("Торговый конвой");
    expect(e.essence).toMatch(/^Честные торговцы/);
    expect(e.complication).toMatch(/варп-шторм/);
    expect(resolveEncounter({ kindRoll: 3, signsRoll: 1, essenceRoll: 1, complicationCheck: 5, complicationRoll: 1 }).complication).toBe("");
    expect(resolveEncounter({ kindRoll: 95, signsRoll: 1, essenceRoll: 1, complicationCheck: 9, complicationRoll: 1 })).toMatchObject({ kind: "На выбор МИ", signs: "" });
  });
});
