// Сторож аудита 17/19 (05.12.2026): исход теста d100 считается только через
// rules/roll-outcome.mjs::testOutcome — там крит 01–05 / 96–100 (core стр. 25).
// Ручное «бросок <= порог» рядом с ним молча теряет крит. Ниже — места, где
// сравнение с броском остаётся законно (не тест персонажа): рейтинги щитов и
// силовых полей, процент Порчи, таблицы, сам roll-outcome. Новое место в
// модуле — либо testOutcome, либо осознанная запись сюда с причиной.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ALLOWED = {
  "module/combat/damage.mjs": 8,              // рейтинги силовых полей / щитов, сустав (не тест)
  "module/combat/defense.mjs": 3,             // шанс Силового Поля
  "module/combat/runic-weaves.mjs": 1,        // рейтинг Фенрисийской Вязи
  "module/combat/shield.mjs": 2,              // рейтинг щита и порог перегрузки
  "module/combat/revenant-pact.mjs": 1,       // ничья встречного теста по броску
  "module/constants/warp-travel.mjs": 1,      // поиск строки таблицы по броску
  "module/rules/warp-route-traits.mjs": 1,    // поиск строки таблицы по броску
  "module/rules/movement-path.mjs": 1,        // не бросок: длина пути
  "module/rules/roll-outcome.mjs": 2,         // сама формула
};

const RE = /(\.total|\brv\w*|\broll\w*|\bd100)\s*<=\s*[A-Za-z(]/;

function walk(d, out = []) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) walk(p, out); else if (p.endsWith(".mjs")) out.push(p);
  }
  return out;
}

describe("тесты d100 — через testOutcome, без ручного «бросок <= порог»", () => {
  it("новых ручных сравнений нет", () => {
    const found = {};
    for (const f of walk("module")) {
      const rel = f.replaceAll("\\", "/");
      for (const line of fs.readFileSync(f, "utf8").split("\n")) {
        if (/^\s*(\/\/|\*)/.test(line) || /testOutcome|criticalOutcome/.test(line) || !RE.test(line)) continue;
        found[rel] = (found[rel] ?? 0) + 1;
      }
    }
    expect(found).toEqual(ALLOWED);
  });
});
