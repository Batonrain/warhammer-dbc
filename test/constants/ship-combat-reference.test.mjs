// Справочники Манёвров и Длительных Действий сверены с Книгой Пустоты v4, гл. V (V5-5…V5-7).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SHIP_MANEUVERS, SHIP_LONG_ACTIONS, crippledCritIndex, getShipCrit } from "../../module/constants/ship-combat.mjs";

const book = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../packs-src/books/void.json"), "utf8"));
const chapter = book.entries.find(e => /^Глава V:/.test(e.name));
const tableRows = pageName => {
  const html = chapter.pages.find(p => p.name === pageName).html;
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const clean = h => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)]
    .map(m => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => clean(c[1])))
    .filter(r => r.length === 3 && r[0] !== "Действие" && r[0] !== "Манёвр");
};

describe("справочники корабельного боя = таблицы книги", () => {
  it("Длительные Действия: все 40 строк таблицы, те же тест и эффект", () => {
    expect(SHIP_LONG_ACTIONS.map(a => [a.name, a.test, a.desc])).toEqual(tableRows("Длительные Действия"));
  });
  it("Манёвры: каждый манёвр таблицы есть в справочнике (в т.ч. 4 новых v4)", () => {
    const ours = SHIP_MANEUVERS.map(m => m.name.toLowerCase());
    const missing = tableRows("Манёвры").map(r => r[0].replace(/^Манёвр по умолчанию$/, "По умолчанию").toLowerCase())
      .filter(n => !ours.includes(n));
    expect(missing).toEqual([]);
    expect(ours).toEqual(expect.arrayContaining(["полный разворот", "над палубой", "под килём", "преследование в кильватер"]));
  });
});

describe("Критическое попадание полуразрушенного корабля (V5-8)", () => {
  it("урон сквозь броню по уже полуразрушенному — крит по величине урона, больше 11 — 11", () => {
    expect([crippledCritIndex(0, 4), crippledCritIndex(0, 15), crippledCritIndex(5, 9), crippledCritIndex(0, 0)]).toEqual([4, 11, 0, 0]);
    expect(getShipCrit(11).name).toBe("Катастрофический урон");
  });
});
