// Живой мир по Книге Пустоты v4, гл. XV (V6-7).
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { parseRollRange } from "../../module/rules/book-tables.mjs";
import { TERRITORY_TRAITS, rollTerritories, rollLandmarks, rollFauna, rollInhabitants } from "../../module/rules/world-life.mjs";

const dice = (...seq) => () => seq.shift();
const strip = s => s.replace(/<[^>]+>/g, "").trim();

describe("живой мир", () => {
  it("сторож: Таблица Черт территории = книга", () => {
    const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
    const page = book.entries.find(e => /^Глава XV:/.test(e.name)).pages.find(p => p.name === "Территории");
    const table = page.html.match(/<table>(?:(?!<\/table>)[\s\S])*Таблица Черт территории[\s\S]*?<\/table>/)[0];
    const rows = table.match(/<tr>[\s\S]*?<\/tr>/g).map(tr => (tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) || []).map(strip));
    const lands = rows[1].slice(1);
    const fromBook = rows.slice(2).map(([trait, ...cols]) => [trait, Object.fromEntries(cols.map((c, i) => [lands[i], c]).filter(([, c]) => c !== "—")
      .map(([l, c]) => { const r = parseRollRange(c); return [l, [r.lo, r.hi]]; }))]);
    expect(TERRITORY_TRAITS).toEqual(fromBook);
  });
  it("территории только у живого мира; число по телу и обитаемости", () => {
    expect(rollTerritories({ size: "large", habitability: "inhospitable" }, dice())).toEqual([]);
    // Зелёная Маленькая: 1 −2 +2 = 1; Лес; 1d5 −2 → 1 бросок; 50 → Эндемик
    expect(rollTerritories({ size: "small", habitability: "verdant" }, dice(1, 1, 2, 50))).toEqual([{ land: "Лес", traits: ["Эндемик"] }]);
  });
  it("ориентиры: Огромный 1d5 +3, у гиганта — Вечный шторм; исключительный — подходящий миру", () => {
    expect(rollLandmarks({ size: "vast" }, dice(1, 50, 50, 50, 50))).toEqual(["Гора", "Гора", "Гора", "Гора"]);
    expect(rollLandmarks({ isGiant: true }, dice(4))).toEqual(["Вечный шторм", "Вечный шторм"]);
    expect(rollLandmarks({ size: "small", climate: "ice", habitability: "inhospitable", atmospherePresence: "none" }, dice(1, 90, 1))).toEqual(["Ледник"]);
  });
  it("фауна и обитатели", () => {
    expect(rollFauna("limitedEcosystem", dice(1, 3, 4))).toEqual([{ archetype: "Гигант", nature: "Левиафан" }]);
    expect(rollFauna("liquidWater", dice())).toEqual([]);
    expect(rollInhabitants("verdant", dice(7))).toBeNull();
    expect(rollInhabitants("verdant", dice(8, 3, 9))).toEqual({ species: "Люди", development: "Первобытное общество", native: true });
    // мёртвый мир: только на 10, Орки перебрасываются, «*» перебрасывается
    expect(rollInhabitants("inhospitable", dice(10, 6, 2, 3, 1))).toEqual({ species: "Люди", development: "Развитая промышленность", native: false });
  });
});
