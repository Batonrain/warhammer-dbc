// test/data/tech-powers-vs-book.test.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Сторож core-7 п.1: профиль каждого из 160 Техночудес в паке совпадает со
//  строками книги (стр. 367–392) — Железо, типы с X, цена активации, Процесс
//  (⚙, ⚡, «X», «(У)»), опыт. До core-7 у всех 160 Железо было пустым, у 59
//  чудес без типа стояло «Императив (X)», 49 Уникальных Процессов и 7 Процессов
//  в ⚡ не были записаны вовсе. Читает обе стороны разом — расхождение книги
//  и пака видно сразу, а не через полгода за столом.
// ════════════════════════════════════════════════════════════════════════════

import { describe, it, expect } from "vitest";
import { packDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { bookTechProfiles, parseBookType, parseBookCost, parseBookProcess } from "../support/book-tech-profiles.mjs";

const norm = s => String(s).toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]/g, "");
const enOf = name => String(name).split("/")[0].trim();
// Имя в книге и в паке расходится артиклем.
const ALIAS = { [norm("Chant of the Remorseless Fist")]: norm("Chant of Remorseless Fist") };
// Цена в опыте по решению Сергея 22 (core-audit): из описания чуда, не из таблицы.
const XP = { "Psalm of the Missing Mosaic": 350, "Fulgurite Core": 250, "Voltagheist Vestments": 500 };

describe("Техночудеса: пак против профилей книги (core-7 п.1)", () => {
  const profiles = bookTechProfiles();
  const docs = packDocuments("tech-powers", "techPower").map(x => x.doc);
  const byEn = new Map(docs.map(d => [norm(enOf(d.name)), d]));
  const find = p => byEn.get(norm(enOf(p.name))) ?? byEn.get(ALIAS[norm(enOf(p.name))]);

  it("в книге 160 профилей, и у каждого есть чудо в паке", () => {
    expect(profiles).toHaveLength(160);
    expect(profiles.filter(p => !find(p)).map(p => p.name)).toEqual([]);
  }, PACK_SCAN_TIMEOUT);

  it("Железо, типы, цена, Процесс и опыт совпадают с книгой", () => {
    const bad = [];
    for (const p of profiles) {
      const d = find(p);
      if (!d) continue;
      const s = d.system;
      const diff = (field, want, have) => {
        if (JSON.stringify(want) !== JSON.stringify(have)) bad.push(`${p.name}: ${field} книга ${JSON.stringify(want)}, пак ${JSON.stringify(have)}`);
      };
      diff("iron", p.iron === "Нет" ? "" : (p.iron ?? ""), s.iron);
      const types = parseBookType(p.type);
      diff("miracleType", types[0]?.type ?? "", s.miracleType);
      if (types[0]) diff("X", types[0].formula || types[0].x, s.ratingFormula || s.rating);
      diff("extraTypes", types.slice(1).map(t => ({ type: t.type, x: t.x })),
        (s.extraTypes ?? []).map(e => ({ type: e.type, x: e.x })));
      if (!/Императив\s*\+/.test(p.price)) {
        const c = parseBookCost(p.price);
        diff("цена", [c.cog, c.en, c.x], [s.cognitionCost, s.energyCost, !!s.costX]);
      }
      const pr = parseBookProcess(p.process);
      diff("Процесс", [pr.process, pr.cog, pr.en, pr.x, pr.unique],
        [!!s.process, s.sustainCost, s.sustainEnergy, !!s.sustainCostX, !!s.uniqueProcess]);
      // Пачка Ж: «Тест: Автоматически» — активация без броска (testSkill "auto").
      diff("тест «Автоматически»", /^Автоматическ/.test(p.test ?? ""), s.testSkill === "auto");
      const xp = XP[enOf(p.name)] ?? Number(String(p.cost).match(/\d+/)?.[0] || 0);
      if (xp) diff("опыт", xp, s.cost);
    }
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);

  it("требования изучения перенесены у 137 чудес (у остальных в книге «Нет»)", () => {
    const withReq = docs.filter(d => (d.flags?.["warhammer-dbc"]?.req ?? []).length);
    const bookReq = profiles.filter(p => p.req && p.req !== "Нет");
    expect(withReq).toHaveLength(bookReq.length);
    expect(bookReq).toHaveLength(137);
  }, PACK_SCAN_TIMEOUT);
});

// core-7 п.2: каждое имя Железа находит предмет в паках — иначе чудо не
// активировалось бы ни у кого (книжные сокращения — ALIASES в rules/tech-iron.mjs).
import { parseIron } from "../../module/rules/tech-iron.mjs";
import { itemHasName } from "../../module/rules/predicates.mjs";
import { allPacksFiles, packFileText } from "../support/pack-docs.mjs";
describe("Железо Техночудес находит предметы паков (core-7 п.2)", () => {
  it("у каждого имени Железа есть имплант, оружие или снаряжение", () => {
    const items = allPacksFiles().filter(f => !/[\\/]books[\\/]/.test(f)).map(f => { try { return JSON.parse(packFileText(f)); } catch { return null; } })
      .filter(d => d?.name && ["implant", "weapon", "gear", "armour", "armor"].includes(d.type));
    const missing = new Set();
    for (const { doc } of packDocuments("tech-powers", "techPower"))
      for (const req of parseIron(doc.system.iron))
        if (req.any && !req.any.some(n => items.some(i => itemHasName(i, n)))) missing.add(req.label);
    expect([...missing]).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});
