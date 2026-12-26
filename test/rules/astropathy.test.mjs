// test/rules/astropathy.test.mjs — Таблица Воздействия варпа (Книга Пустоты v4, «Астропатия»).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { WARP_EFFECT_TABLE, warpEffectByRoll, isAstralTelepathy } from "../../module/rules/astropathy.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

describe("Воздействие варпа", () => {
  it("границы диапазонов как в книге: 07/14/…/75/00", () => {
    expect(WARP_EFFECT_TABLE.map(r => r.max)).toEqual([7, 14, 21, 28, 35, 42, 49, 56, 63, 75, 100]);
    expect(warpEffectByRoll(7)).toBe(WARP_EFFECT_TABLE[0]);
    expect(warpEffectByRoll(8)).toBe(WARP_EFFECT_TABLE[1]);
    expect(warpEffectByRoll(76)).toBe(WARP_EFFECT_TABLE[10]);
  });
  it("итог с −20 ниже 1 берёт первую строку", () => {
    expect(warpEffectByRoll(5 - 20)).toBe(WARP_EFFECT_TABLE[0]);
  });
  it("текст строк совпадает с книгой (первые слова каждой строки)", () => {
    const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
    const html = book.entries.find(e => e.name.startsWith("Глава XIV")).pages.find(p => p.name === "Астропатия").html;
    for (const r of WARP_EFFECT_TABLE) expect(html).toContain(r.text.split(" ").slice(0, 5).join(" "));
  });
  it("передача — только Astral Telepathy", () => {
    expect(isAstralTelepathy({ name: "Astral Telepathy / Астральная Телепатия" })).toBe(true);
    expect(isAstralTelepathy({ name: "Astral Listener / Астральный Слушатель" })).toBe(false);
  });
});
