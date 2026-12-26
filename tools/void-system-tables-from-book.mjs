// tools/void-system-tables-from-book.mjs
// Таблицы бросков Главы XV «Пустота» (Книга Пустоты v4): создание системы,
// звёзды, элементы, планеты, ресурсы, фауна, обитатели, аномалии, фракции →
// module/constants/void-system-tables.mjs (ключ — заголовок таблицы).
// Запуск: node tools/void-system-tables-from-book.mjs

import fs from "node:fs";
import { parseBookRollTables } from "../module/rules/book-tables.mjs";

const OUT = "module/constants/void-system-tables.mjs";

export function buildVoidSystemTables(book) {
  const ch = book.entries.find(e => /^Глава XV:/.test(e.name));
  const out = {};
  for (const p of ch.pages) {
    for (const t of parseBookRollTables(p.html, { groups: true })) {
      if (!t.rows.length) continue;
      out[t.title] = { page: p.name, die: t.die, rows: t.rows.map(({ lo, hi, cells, group }) => ({ lo, hi, cells, ...(group ? { group } : {}) })) };
    }
  }
  return out;
}

export function renderVoidSystemTables(tables) {
  const json = JSON.stringify(tables, null, 1).replace(/:\s*Infinity/g, ": Infinity");
  return `// module/constants/void-system-tables.mjs
// СОЗДАНО tools/void-system-tables-from-book.mjs из Книги Пустоты v4, гл. XV.
// Руками не править: поправить книгу и перезапустить генератор.

export const VOID_SYSTEM_TABLES = ${json};
`;
}

if (process.argv[1]?.endsWith("void-system-tables-from-book.mjs")) {
  const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
  const tables = buildVoidSystemTables(book);
  fs.writeFileSync(OUT, renderVoidSystemTables(tables));
  console.log(`${OUT}: ${Object.keys(tables).length} таблиц`);
}
