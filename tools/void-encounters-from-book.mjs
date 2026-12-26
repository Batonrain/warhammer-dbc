// tools/void-encounters-from-book.mjs
// Встречи в пути (Книга Пустоты v4, гл. VIII): Таблица Встреч, Признаки и Суть
// каждой встречи, Таблица Осложнений → module/constants/void-encounters.mjs.
// Запуск: node tools/void-encounters-from-book.mjs

import fs from "node:fs";
import { parseBookRollTables } from "../module/rules/book-tables.mjs";

const OUT = "module/constants/void-encounters.mjs";

export function buildVoidEncounters(book) {
  const ch = book.entries.find(e => /^Глава VIII:/.test(e.name));
  const page = name => ch.pages.find(p => p.name === name)?.html || "";
  const slim = t => ({ title: t.title, die: t.die, rows: t.rows.map(({ lo, hi, text }) => ({ lo, hi: hi === Infinity ? 999 : hi, text })) });
  const kinds = slim(parseBookRollTables(page("Встречи")).find(t => /Таблица Встреч/.test(t.title)));
  const list = parseBookRollTables(page("Список встреч"));
  const details = {};
  for (const t of list) {
    const m = t.title.match(/^(.+?):\s*(Признаки|Суть)$/);
    if (!m) continue;
    (details[m[1]] ??= {})[m[2] === "Признаки" ? "signs" : "essence"] = slim(t);
  }
  const complications = slim(parseBookRollTables(page("Осложнения")).find(t => /Осложнений/.test(t.title)));
  return { kinds, details, complications };
}

if (process.argv[1]?.endsWith("void-encounters-from-book.mjs")) {
  const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
  const data = buildVoidEncounters(book);
  fs.writeFileSync(OUT, `// Сгенерировано tools/void-encounters-from-book.mjs из Книги Пустоты v4 (гл. VIII «Встречи»). Руками не править.\nexport const VOID_ENCOUNTERS = ${JSON.stringify(data, null, 2)};\n`);
  console.log(`встреч: ${data.kinds.rows.length}; с таблицами: ${Object.keys(data.details).length}; осложнений: ${data.complications.rows.length}`);
}
