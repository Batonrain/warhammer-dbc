// test/tools/void-nodes-from-book.test.mjs
//
// Генератор узлов по таблицам главы IV Книги Пустоты v4: чтение таблиц
// (rowspan, потерянный при переносе rowspan, пустая угловая ячейка),
// сопоставление с паком по похожести имён и то, что пак совпадает с книгой
// (прогон генератора ничего бы не поменял).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readNodes, readPack, matchRows, nameSim, hullSet, powerOf, nodeSystem, updatedSystem }
  from "../../tools/void-nodes-from-book.mjs";
import { parseProp } from "../../tools/void-hulls-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
const { rows, descs } = readNodes(book);

describe("чтение таблиц главы IV", () => {
  it("525 строк в 36 таблицах", () => {
    expect(rows).toHaveLength(525);
    expect(new Set(rows.map(r => r.caption)).size).toBe(36);
  });
  it("rowspan разворачивается: пять вариантов Mimic Drive с общими Свойствами, SP и R", () => {
    const mimic = rows.filter(r => r.name === "Mimic Drive");
    expect(mimic.map(r => r["P.Gen"])).toEqual(["44", "49", "64", "79", "89"]);
    expect(new Set(mimic.map(r => r["Свойства"] + r.SP + r.R)).size).toBe(1);
  });
  it("потерянный rowspan: Skullhammer для Гранд-крейсеров и Линкоров — P 5, остальное как у строки выше", () => {
    const sk = rows.filter(r => r.name === "Skullhammer Bombardment Cannon");
    expect(sk.map(r => [r["Корпуса"], r.P])).toEqual([["Лёгкие крейсеры, Крейсеры, Линейные крейсеры", "3"], ["Гранд-крейсеры, Линкоры", "5"]]);
    expect(sk[1].Dmg).toBe(sk[0].Dmg);
  });
  it("таблица торпед с пустой угловой ячейкой читается", () => {
    expect(rows.filter(r => r.wType === "torpedo")).toHaveLength(10);
  });
  it("описания узлов берутся и из h4, и из h5 (орудия)", () => {
    expect(descs.get([...descs.keys()].find(k => k.includes("railgun")))?.ru).toBe("Батарея рельсотронов тау");
  });
});

describe("сопоставление имён", () => {
  it("другое написание и порядок слов — то же имя, другой номер — нет", () => {
    expect(nameSim("Jovian Pattern Class 1 Drive", "Jupiter Pattern Class 1")).toBe(1);
    expect(nameSim("M-100 Augur Array", "Mark-100 Auger Array")).toBe(1);
    expect(nameSim("Vitae Pattern Life Sustainer", "Life Sustainer Vitae Pattern (Cruisers+)")).toBe(1);
    expect(nameSim("Strelov 1 Warp Engine", "Strelov-2")).toBe(0);
  });
  it("корпуса из текста", () => {
    expect([...hullSet("Лёгкие крейсеры, Крейсеры")]).toEqual(["LC", "C"]);
    expect(hullSet("Все").size).toBe(8);
  });
});

describe("поля узла из строки", () => {
  it("P двигателя — выработка (P.Gen), «+N» у прочих — тоже выработка, иначе трата", () => {
    expect(powerOf({ "P.Gen": "39" }, "drive")).toBe(-39);
    expect(powerOf({ P: "+10" }, "supplemental")).toBe(-10);
    expect(powerOf({ P: "3" }, "supplemental")).toBe(3);
  });
  it("рейтинги Свойств: число с оговоркой, коды из списка значений", () => {
    expect(parseProp("Tempered Flesh (+2; мин. 0; только разгерметизация)")).toEqual({ key: "temperedFlesh", rating: 2 });
    expect(parseProp("Location Requirements (Н, К)")).toEqual({ key: "locationReq", rating: "prow,keel" });
    expect(parseProp("Penetrating (Void Shields)")).toEqual({ key: "penetrating", rating: "voidShields" });
  });
  it("нова-орудие: дальность «6–40» и крюйт-камера на 20 боеголовок; торпеды — GR из таблицы; Тёмная пушка без боезапаса", () => {
    const weapon = name => nodeSystem(rows.find(r => r.name === name)).weapon;
    expect(weapon("Mars-Pattern Nova Cannon")).toMatchObject({ wType: "nova", rangeMin: 6, range: 40, gr: 20 });
    expect(weapon("Gryphonne-Pattern Torpedo Tubes")).toMatchObject({ wType: "torpedo", strength: 4, gr: 24 });
    expect(weapon("Dark Cannon")).toMatchObject({ noAmmo: true });
    expect(weapon("Thunderstrike Macrocannons")).toMatchObject({ noAmmo: false, rangeMin: 0, range: 4 });
  });
  it("LC из Свойства обнуляет старое поле lcBonus (не считать дважды)", () => {
    const sys = nodeSystem({ kind: "hold", P: "1", SPC: "2", SP: "1", R: "0", "Корпуса": "Все", "Свойства": "LC (10)" }, { lcBonus: 10 });
    expect(sys.lcBonus).toBe(0);
    expect(sys.shipProps).toEqual([{ key: "lc", rating: 10 }]);
  });
  it("у «Особое» ручные чипы сохраняются, без него — снимаются", () => {
    const prev = { shipProps: [{ key: "external" }] };
    const base = { kind: "supplemental", P: "1", SPC: "1", SP: "1", R: "0", "Корпуса": "Все" };
    expect(nodeSystem({ ...base, "Свойства": "Особое" }, prev).shipProps).toEqual([{ key: "external" }]);
    expect(nodeSystem({ ...base, "Свойства": "Нет" }, prev).shipProps).toEqual([]);
  });
});

describe("узлы пака совпадают с таблицами книги", () => {
  const pack = readPack();
  const match = matchRows(rows, pack, descs);

  it("каждая строка книги нашла свой узел, узел — одну строку", () => {
    expect(rows.filter((r, i) => !match.has(i)).map(r => `${r.dir}: ${r.name}`)).toEqual([]);
    expect(new Set([...match.values()].map(e => e.doc._id)).size).toBe(rows.length);
  });

  it("числа, корпуса и Свойства каждого узла — как в его строке", () => {
    const wrong = [];
    rows.forEach((row, i) => {
      const e = match.get(i);
      if (e.dir !== row.dir) wrong.push(`не в своём каталоге: ${e.doc.name}`);
      const exp = updatedSystem(row, e.doc.system);
      exp.description = e.doc.system.description;   // описание дописывается только в пустое
      if (JSON.stringify(exp) !== JSON.stringify(e.doc.system)) wrong.push(`${row.dir}: ${row.name} [${row["Корпуса"]}]`);
    });
    expect(wrong).toEqual([]);
  });
});
