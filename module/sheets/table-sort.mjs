// module/sheets/table-sort.mjs
// ════════════════════════════════════════════════════════════════════════
//  Сортировка таблиц листа щелчком по заголовку (фидбек Сергея 01.01.2027,
//  макет одобрен «Верстай»): ▲ → ▼ → снова порядок добавления. Выбор
//  запоминается для каждой таблицы на этом компьютере (localStorage) — на всех
//  листах сразу, ключ по классам таблицы и её заголовкам.
//
//  Строка с одной ячейкой (описание под ▸, подстроки модов) едет вместе со
//  строкой над ней. Сортировка только переставляет узлы — данные не трогает.
// ════════════════════════════════════════════════════════════════════════

const STORE = "warhammer-dbc.tableSort";
const NEXT = { "": "asc", asc: "desc", desc: "" };

/** Ключ ячейки: число (Вес, Кол-во, «−10»), иначе текст; пустая с галочкой — 1/0. */
export function cellSortKey({ text = "", checked = null } = {}) {
  // Значок в начале ячейки (✓/✗ доступности ритуала) не сортирует: иначе «по алфавиту» группирует по значку.
  const t = String(text).replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}+\-−–]+/u, "");
  if (!t && checked !== null) return checked ? 1 : 0;
  const num = t.replace(/[−–]/g, "-").replace(",", ".");
  if (/^[+-]?\d+(\.\d+)?$/.test(num)) return Number(num);
  return t.toLocaleLowerCase("ru");
}

/** Сравнение ключей: числа между собой по величине, числа раньше текста, пустое в конце. */
export function compareSortKeys(a, b) {
  const an = typeof a === "number", bn = typeof b === "number";
  if (an && bn) return a - b;
  if (an !== bn) return an ? -1 : 1;
  if (!a !== !b) return a ? -1 : 1;
  return a.localeCompare(b, "ru", { numeric: true });
}

/** Строки tbody → блоки: строка из нескольких ячеек начинает блок, однояческая прилипает к нему. */
export function tableBlocks(rows) {
  const blocks = [];
  for (const row of rows) {
    if (row.cells.length > 1 || !blocks.length) blocks.push([row]);
    else blocks.at(-1).push(row);
  }
  return blocks;
}

/** Порядок блоков; dir "" — исходный (orig — индекс блока до сортировок). */
export function sortBlocks(blocks, keyOf, dir, origOf) {
  const sign = dir === "desc" ? -1 : 1;
  return [...blocks].sort((x, y) => dir
    ? sign * compareSortKeys(keyOf(x), keyOf(y)) || origOf(x) - origOf(y)
    : origOf(x) - origOf(y));
}

export const nextSortDir = (dir) => NEXT[dir ?? ""] ?? "";

const tableId = (table) => [...table.classList].sort().join(".") + "|"
  + [...table.tHead.rows[0].cells].map(th => th.textContent.trim()).join("/");

const readStore = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };

function applySort(table, col, dir) {
  const body = table.tBodies[0];
  if (!body) return;
  const blocks = tableBlocks([...body.rows]);
  blocks.forEach((b, i) => { b[0].dataset.sortOrig ??= String(i); });
  const keyOf = (b) => {
    const cell = b[0].cells[col];
    const cb = cell?.querySelector('input[type="checkbox"]');
    return cellSortKey({ text: cell?.textContent ?? "", checked: cb ? cb.checked : null });
  };
  for (const b of sortBlocks(blocks, keyOf, dir, (x) => Number(x[0].dataset.sortOrig))) body.append(...b);
  for (const th of table.tHead.rows[0].cells) th.classList.remove("wh-sort-asc", "wh-sort-desc");
  if (dir) table.tHead.rows[0].cells[col]?.classList.add(`wh-sort-${dir}`);
}

/** Повесить сортировку на все таблицы .items-table внутри root и вернуть запомненный порядок. */
export function activateTableSort(root) {
  const store = readStore();
  for (const table of root.querySelectorAll("table.items-table")) {
    const head = table.tHead?.rows[0];
    if (!head) continue;
    const id = tableId(table);
    [...head.cells].forEach((th, col) => {
      // Частичный ре-рендер оставляет старые заголовки — второй слушатель перещёлкнул бы ▲ сразу в ▼.
      if (!th.textContent.trim() || th.dataset.sortBound) return;
      th.dataset.sortBound = "1";
      th.classList.add("wh-sortable");
      th.addEventListener("click", () => {
        const all = readStore();
        const dir = nextSortDir(all[id]?.col === col ? all[id].dir : "");
        if (dir) all[id] = { col, dir }; else delete all[id];
        localStorage.setItem(STORE, JSON.stringify(all));
        applySort(table, col, dir);
      });
    });
    const saved = store[id];
    if (saved?.dir && saved.col < head.cells.length) applySort(table, saved.col, saved.dir);
  }
}
