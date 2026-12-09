// test/support/book-tech-profiles.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Профили Техночудес из книги (packs-src/books/core.json, гл. VI, стр.
//  367–392): «Стоимость · Требования · Железо · Цена · Действие · Процесс ·
//  Тест · Дальность · Тип · Эффект» под заголовком <h4> каждого чуда.
//  Тот же разбор, которым генератор core-7 перенёс данные в packs-src/tech-powers
//  (session-state/core-7/gen-data.mjs), — сторож сравнивает с ним пак.
// ════════════════════════════════════════════════════════════════════════════

import { readFileSync } from "node:fs";

const strip = h => String(h).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const KEYS = ["Стоимость", "Требования", "Железо", "Цена", "Действие", "Процесс", "Тест", "Дальность", "Тип", "Эффект"];

/** Все профили Техночудес книги: [{name, page, cost, req, iron, price, process, type, …}]. */
export function bookTechProfiles(bookPath = "packs-src/books/core.json") {
  const book = JSON.parse(readFileSync(bookPath, "utf8"));
  const pages = [];
  (function walk(e) { for (const x of e.entries || []) { for (const p of x.pages || []) pages.push(p); walk(x); } })(book);
  const stop = "(?:\\||" + KEYS.map(k => k + ":").join("|") + "|$)";
  const out = [];
  for (const p of pages) {
    if (!(p.pdfPage >= 367 && p.pdfPage <= 392)) continue;
    for (const part of p.html.split(/<h4>/).slice(1)) {
      const name = strip(part.slice(0, part.indexOf("</h4>")));
      const txt = strip(part.slice(part.indexOf("</h4>") + 5).split(/<h[1-4]>/)[0]);
      if (!/Стоимость:/.test(txt) || !/Тип:/.test(txt)) continue;
      const f = k => txt.match(new RegExp(k + ":\\s*(.*?)\\s*" + stop))?.[1]?.trim() ?? null;
      out.push({ name, page: p.pdfPage, cost: f("Стоимость"), req: f("Требования"), iron: f("Железо"),
        price: f("Цена"), process: f("Процесс"), test: f("Тест"), type: f("Тип") });
    }
  }
  return out;
}

const TYPE_KEYS = { "Анима": "anima", "Доктрина": "doctrine", "Императив": "imperative", "Компенсатор": "compensator",
  "Манипула": "manipula", "Пассивное": "passive", "Славословие": "slavoslovie" };

/** «Императив (I.b×2), Славословие (1)» → [{type, x, formula}] только моделируемых типов. */
export function parseBookType(str) {
  const out = [];
  for (const part of String(str ?? "").split(/,\s*/)) {
    const m = part.trim().match(/^([А-Яа-яЁё]+)\s*(?:\(([^)]*)\))?$/);
    if (!m || !TYPE_KEYS[m[1]]) continue;
    const raw = (m[2] ?? "").trim();
    out.push({ type: TYPE_KEYS[m[1]], x: /^\d+$/.test(raw) ? Number(raw) : 0,
      formula: /^\d+$/.test(raw) ? "" : raw.replace(/×/g, "*") });
  }
  return out;
}

/** «1 ⚙, 1 ⚡», «½ ⚙», «X ⚙», «Нет» → {cog, en, x}. */
export function parseBookCost(str) {
  const r = { cog: 0, en: 0, x: false };
  const s = String(str ?? "").trim();
  if (!s || s === "Нет") return r;
  for (const part of s.split(/,\s*/)) {
    let m;
    if ((m = part.match(/^(½|\d+)\s*⚙$/))) r.cog = m[1] === "½" ? 0.5 : Number(m[1]);
    else if ((m = part.match(/^(\d+)\s*⚡$/))) r.en = Number(m[1]);
    else if (/^X\s*⚙$/.test(part)) r.x = true;
  }
  return r;
}

/** «1 ⚙ (У)», «Да», «Нет» → {process, cog, en, x, unique}. */
export function parseBookProcess(str) {
  let s = String(str ?? "").trim();
  const unique = /\(У\)\s*$/.test(s);
  s = s.replace(/\(У\)\s*$/, "").trim();
  if (!s || s === "Нет") return { process: false, cog: 0, en: 0, x: false, unique: false };
  if (s === "Да") return { process: true, cog: 0, en: 0, x: false, unique };
  return { process: true, ...parseBookCost(s), unique };
}
