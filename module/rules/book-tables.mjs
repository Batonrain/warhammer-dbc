// module/rules/book-tables.mjs
// Разбор таблиц бросков из HTML страницы книги (packs-src/books/*.json):
// заголовок — <th colspan>, строки — «1–5 | текст». Нужен генераторам данных
// (tools/void-*-from-book.mjs) и тестам-сторожам «данные = книга».

const strip = s => String(s ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** «01–06», «7», «91–00», «5+» → {lo, hi}; 00 читается как 100. */
export function parseRollRange(cell) {
  const nums = strip(cell).match(/\d+/g);
  if (!nums) return null;
  const n = x => (x === "00" ? 100 : Number(x));
  const lo = n(nums[0]);
  const hi = nums.length > 1 ? n(nums[1]) : (/\+/.test(cell) ? Infinity : lo);
  return { lo, hi };
}

/**
 * Все таблицы бросков страницы: [{title, die, rows:[{lo, hi, text, cells}]}].
 * {groups:true} — ещё и подзаголовки внутри таблицы («Котёл», «Две звезды» —
 * строка из одной ячейки colspan; «Мощная» — первая ячейка rowspan): строка
 * получает group.
 */
export function parseBookRollTables(html, { groups = false } = {}) {
  const tables = [];
  let cur = null, group = "";
  for (const tr of String(html ?? "").match(/<tr>[\s\S]*?<\/tr>/g) || []) {
    const ths = tr.match(/<th[^>]*>[\s\S]*?<\/th>/g) || [];
    let tds = tr.match(/<td[^>]*>[\s\S]*?<\/td>/g) || [];
    if (ths.length === 1 && /colspan/.test(ths[0])) { cur = { title: strip(ths[0]), die: "", rows: [] }; group = ""; tables.push(cur); continue; }
    if (ths.length && !tds.length) { if (cur) cur.die = strip(ths[0]); continue; }
    if (groups && tds.length === 1 && /colspan/.test(tds[0])) { group = strip(tds[0]); continue; }
    if (groups && tds.length > 2 && /rowspan/.test(tds[0]) && !parseRollRange(tds[0])) { group = strip(tds[0]); tds = tds.slice(1); }
    if (!cur || tds.length < 2) continue;
    const range = parseRollRange(tds[0]);
    if (!range) continue;
    const cells = tds.slice(1).map(strip);
    cur.rows.push({ ...range, text: cells.join(" — "), cells, ...(groups && group ? { group } : {}) });
  }
  return tables;
}

/** Строка таблицы по броску. */
export function rollTableRow(table, roll) {
  const r = Number(roll);
  return table?.rows?.find(x => r >= x.lo && r <= x.hi) ?? null;
}
