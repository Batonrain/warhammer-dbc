// test/tools/void-psykana-from-book.test.mjs — псайкана Книги Пустоты v4 (гл. XIV).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readAll, powerSystem, parseTest, parseDamage, readDir, GROUPS } from "../../tools/void-psykana-from-book.mjs";
import { PSY_DISCIPLINES } from "../../module/constants/disciplines.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const rows = readAll(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));
const by = n => rows.find(r => r.name.startsWith(n));

describe("псайкана Книги Пустоты v4", () => {
  it("психотест и урон из строки книги", () => {
    expect(parseTest("Psyniscience(P) −20")).toEqual({ testChar: "psyniscience", testMod: -20 });   // тест Навыка, не голое P
    expect(parseTest("W +0 vs W +0")).toEqual({ testChar: "wp", testMod: 0 });
    expect(parseDamage("получает 1d5 +PR E урона, Pen 6+PR, и")).toMatchObject({ damage: "1d5+PR", damageType: "energy", penetration: "6+PR", plusFatigue: false });
    expect(parseDamage("наносит 1d10 +PR + уровень Усталости цели E урона, Pen 4+PR")).toMatchObject({ damage: "1d10+PR", plusFatigue: true });
  });
  it("18 корабельных техник, 8 сил Пустоты, 10 сил Духовной опеки", () => {
    expect(rows.filter(r => r.group === "ship")).toHaveLength(18);
    expect(rows.filter(r => r.group === "void")).toHaveLength(8);
    expect(rows.filter(r => r.group === "soulWard")).toHaveLength(10);
    for (const k of ["void", "soulWard"]) expect(PSY_DISCIPLINES[k]?.group).toBe("Редкие");
  });
  it("корабельная техника: дисциплина раздела, Длительное, без цены; сила: шапка, слитый «Тип»", () => {
    expect(powerSystem(by("Empyrean Storm"))).toMatchObject({ discipline: "sorcery", action: "extended", cost: 0, testChar: "wp", testMod: -40, requirement: "Warp Vortex" });
    expect(powerSystem(by("Abjure the Vessel")).requirement).toBe("Psyker, Forbidden Lore (Psykers) +10");
    expect(powerSystem(by("Bastion of the Imperium"))).toMatchObject({ range: "касание", powerType: "concentration", sustainable: true, prRequired: 3, requirement: "Heresy's Price" });
    expect(powerSystem(by("Freeze the Soul"))).toMatchObject({ powerType: "attack", shootSubtype: "blast", damage: "2d10+PR", penetration: "6+PR" });
  });
  it("пак совпадает с книгой", () => {
    const wrong = [];
    for (const g of GROUPS) {
      const pack = readDir(path.join(ROOT, "packs-src/psychic-powers", g.dir)).map(e => e.doc);
      for (const r of rows.filter(x => x.group === g.key)) {
        const d = pack.find(x => x.name === r.name);
        if (!d || JSON.stringify(powerSystem(r, d.system)) !== JSON.stringify(d.system)) wrong.push(r.name);
      }
    }
    expect(wrong).toEqual([]);
  });
});
