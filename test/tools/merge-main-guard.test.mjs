// test/tools/merge-main-guard.test.mjs
//
// Сторож перед merge origin/main в общую рабочую копию (wdbc-cwq2f, инцидент
// 21.09.2026 — сессия «Оружие Наследия» потеряла несохранённые правки, когда
// параллельная сессия смёрджила origin/main прямо в общий main). Разбор
// вывода git проверяется как чистая функция, без реального репозитория —
// тем же приёмом, что parseDirtyPaths (test/tools/git-status.test.mjs).

import { describe, it, expect } from "vitest";
import { mergeTreeHasConflicts, blockingDirtyPaths, parseMergeTree, conflictHunks } from "../../tools/merge-main.mjs";
import { uncommittedRepoPaths } from "../../tools/git-status.mjs";

describe("mergeTreeHasConflicts", () => {
  it("пустой вывод — конфликтов нет", () => {
    expect(mergeTreeHasConflicts("")).toBe(false);
  });

  it("вывод без конфликтных маркеров — конфликтов нет", () => {
    expect(mergeTreeHasConflicts("module/foo.mjs\n")).toBe(false);
  });

  it("вывод с маркером <<<<<<< — конфликт есть", () => {
    const out = "module/foo.mjs\n<<<<<<< main\nа\n=======\nб\n>>>>>>> origin/main\n";
    expect(mergeTreeHasConflicts(out)).toBe(true);
  });

  it("undefined/null вывод — не падает, считает 'конфликтов нет'", () => {
    expect(mergeTreeHasConflicts(undefined)).toBe(false);
    expect(mergeTreeHasConflicts(null)).toBe(false);
  });
});

describe("uncommittedRepoPaths — сторож экспортирует функцию для всего репозитория", () => {
  it("реально запускается без падения (свой репозиторий)", () => {
    expect(() => uncommittedRepoPaths()).not.toThrow();
    expect(Array.isArray(uncommittedRepoPaths())).toBe(true);
  });
});

// Предложения П46.1, П46.2, П48.1 (приняты 25.12).

describe("blockingDirtyPaths — мешает только пересечение с файлами main", () => {
  it("чужие .claude/tools, которых main не трогает, не мешают", () => {
    expect(blockingDirtyPaths([".claude/skills/x.md", "tools/a.mjs"], ["module/b.mjs"])).toEqual([]);
  });
  it("тот же файл — мешает", () => {
    expect(blockingDirtyPaths(["module/b.mjs", "tools/a.mjs"], ["module/b.mjs"])).toEqual(["module/b.mjs"]);
  });
  it("неотслеживаемая папка, куда main кладёт файл, — мешает", () => {
    expect(blockingDirtyPaths(["docs/new/"], ["docs/new/a.md"])).toEqual(["docs/new/"]);
    expect(blockingDirtyPaths(["docs/new/"], ["docs/other.md"])).toEqual([]);
  });
});

describe("parseMergeTree", () => {
  it("дерево и конфликтные файлы", () => {
    expect(parseMergeTree("abc123\nmodule/a.mjs\nmodule/b.mjs\n")).toEqual({ tree: "abc123", conflicted: ["module/a.mjs", "module/b.mjs"] });
    expect(parseMergeTree("abc123\n")).toEqual({ tree: "abc123", conflicted: [] });
  });
});

describe("conflictHunks — подсказка по кускам", () => {
  it("ваша правка вошла в main с доработкой — «можно взять main»; разные — руками", () => {
    const text = [
      "a", "<<<<<<< HEAD", "  x = 1;", "=======", "  x = 1;", "  y = 2;", ">>>>>>> origin/main",
      "b", "<<<<<<< HEAD", "  z = 3;", "||||||| base", "  z = 0;", "=======", "  z = 4;", ">>>>>>> origin/main"
    ].join("\n");
    const h = conflictHunks(text);
    expect(h.map(x => x.oursInTheirs)).toEqual([true, false]);
    expect(h[1].ours).toEqual(["  z = 3;"]);
  });
});
