// test/sheets/table-sort.test.mjs — сортировка таблиц листа по заголовку (фидбек 01.01.2027).
import { describe, it, expect } from "vitest";
import { cellSortKey, compareSortKeys, tableBlocks, sortBlocks, nextSortDir } from "../../module/sheets/table-sort.mjs";

describe("ключ ячейки", () => {
  it("числа — числами, в том числе с типографским минусом и запятой", () => {
    expect(cellSortKey({ text: " 12 " })).toBe(12);
    expect(cellSortKey({ text: "−10" })).toBe(-10);
    expect(cellSortKey({ text: "0,5" })).toBe(0.5);
  });
  it("текст — без регистра; пустая ячейка с галочкой — 1/0", () => {
    expect(cellSortKey({ text: "Врата Варпа" })).toBe("врата варпа");
    expect(cellSortKey({ text: "", checked: true })).toBe(1);
    expect(cellSortKey({ text: "", checked: false })).toBe(0);
  });
  it("значок ✓/✗ перед названием не участвует (ритуалы по алфавиту)", () => {
    expect(cellSortKey({ text: "✓ Призыв Низшего" })).toBe("призыв низшего");
    expect(compareSortKeys(cellSortKey({ text: "✗ Призыв Демонического" }), cellSortKey({ text: "✓ Призыв Низшего" }))).toBeLessThan(0);
  });
});

describe("сравнение", () => {
  it("9 раньше 10 (не как строки), числа раньше текста, пустое в конце", () => {
    const keys = ["б", "", 10, "а", 9];
    expect([...keys].sort(compareSortKeys)).toEqual([9, 10, "а", "б", ""]);
  });
});

describe("блоки и порядок", () => {
  const row = (name, n = 3) => ({ name, cells: Array(n).fill(0) });
  const rows = [row("Призыв"), row("описание Призыва", 1), row("Аура"), row("описание Ауры", 1), row("Врата")];

  it("однояческая строка описания едет со своей строкой", () => {
    expect(tableBlocks(rows).map(b => b.map(r => r.name))).toEqual([
      ["Призыв", "описание Призыва"], ["Аура", "описание Ауры"], ["Врата"]]);
  });

  it("▲, ▼ и снова порядок добавления", () => {
    const blocks = tableBlocks(rows);
    const orig = new Map(blocks.map((b, i) => [b, i]));
    const names = (dir) => sortBlocks(blocks, b => cellSortKey({ text: b[0].name }), dir, b => orig.get(b)).map(b => b[0].name);
    expect(names("asc")).toEqual(["Аура", "Врата", "Призыв"]);
    expect(names("desc")).toEqual(["Призыв", "Врата", "Аура"]);
    expect(names("")).toEqual(["Призыв", "Аура", "Врата"]);
  });

  it("щелчки по заголовку: ▲ → ▼ → без сортировки", () => {
    expect(nextSortDir("")).toBe("asc");
    expect(nextSortDir("asc")).toBe("desc");
    expect(nextSortDir("desc")).toBe("");
  });
});
