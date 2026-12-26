// tools/void-distortions-from-book.mjs
// Таблица Искажений кораблей (Книга Пустоты v4, гл. XI «Осквернение»): 50 записей
// с описаниями и Таблицами Субмутаций → module/constants/void-distortions.mjs.
// Запуск: node tools/void-distortions-from-book.mjs

import fs from "node:fs";
import { parseBookRollTables, parseRollRange } from "../module/rules/book-tables.mjs";

const OUT = "module/constants/void-distortions.mjs";

/** Описание: страница без заголовка, Таблицы Субмутаций и цветовых обёрток (профили и орудия остаются). */
const descHtml = html => String(html)
  .replace(/<h\d[^>]*>[\s\S]*?<\/h\d>/g, "")
  .replace(/<table[\s\S]*?<\/table>/g, t => (/Субмутац/.test(t) ? "" : t))
  .replace(/<\/?span[^>]*>/g, "")
  .replace(/<\/strong><strong>/g, "")
  .trim();

export function buildVoidDistortions(book) {
  const ch = book.entries.find(e => /^Глава XI:/.test(e.name));
  const out = [];
  for (const p of ch.pages) {
    const m = p.name.match(/^([\d–-]+)\s*\|\s*(.+)$/);
    if (!m) continue;
    const { lo, hi } = parseRollRange(m[1]);
    const rec = { min: lo, max: hi, name: m[2].trim(), desc: descHtml(p.html) };
    const sub = parseBookRollTables(p.html).find(t => /Субмутац/i.test(t.title));
    if (sub) {
      rec.submut = {
        label: `${sub.title} (${sub.die || "1d10"})`,
        table: sub.rows.map(r => {
          const t = r.cells.join(" — ");
          const i = t.indexOf(":");
          return { min: r.lo, max: r.hi, name: i > 0 && i < 60 ? t.slice(0, i).trim() : t.slice(0, 40), desc: i > 0 && i < 60 ? t.slice(i + 1).trim() : t };
        })
      };
    }
    out.push(rec);
  }
  return out.sort((a, b) => a.min - b.min);
}

if (process.argv[1]?.endsWith("void-distortions-from-book.mjs")) {
  const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
  const data = buildVoidDistortions(book);
  fs.writeFileSync(OUT, `// Сгенерировано tools/void-distortions-from-book.mjs из Книги Пустоты v4 (гл. XI «Искажения»). Руками не править.\nexport const VOID_DISTORTIONS = ${JSON.stringify(data, null, 2)};\n`);
  console.log(`искажений: ${data.length}; с субмутациями: ${data.filter(d => d.submut).length}`);
}
