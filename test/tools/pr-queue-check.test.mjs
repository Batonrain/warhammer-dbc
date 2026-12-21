// test/tools/pr-queue-check.test.mjs
//
// Сторож «Конца сессии»: блоки «Проверить в Foundry» и «Разобрать» из
// описаний PR облачных сессий должны оказаться в t (до 21.12.2026 — в bd).
// 19.11.2026 пять PR
// (#571–575) висели с такими блоками, пока владелец не заметил сам.

import { describe, it, expect } from "vitest";
import { parseQueueBlocks, queueDebt } from "../../tools/pr-queue-check.mjs";

const BODY = `## Что сделано
- что-то

## Проверить в Foundry (очередь testing)

1. Первое.
2. Второе,
   продолжение второго.
- [ ] Третье с галочкой.

## Разобрать (не автоматизировано; в облаке нет t и Sahara)

- **Гидрае** — переброс.
  - вложенный пункт
- Острие Копья.

Для игры: строка, а не пункт.
- это уже не блок
`;

describe("parseQueueBlocks", () => {
  it("берёт пункты верхнего уровня обоих блоков", () => {
    const b = parseQueueBlocks(BODY);
    expect(b.testing).toEqual(["Первое.", "Второе, продолжение второго.", "Третье с галочкой."]);
    expect(b.razobrat).toHaveLength(2);
    expect(b.razobrat[0]).toContain("вложенный пункт");
  });

  it("без блоков — пусто", () => {
    expect(parseQueueBlocks("## Итог\n- a")).toEqual({ testing: [], razobrat: [] });
    expect(parseQueueBlocks(undefined)).toEqual({ testing: [], razobrat: [] });
  });

  it("«---» закрывает блок", () => {
    expect(parseQueueBlocks("## Разобрать\n- a\n---\n- b").razobrat).toEqual(["a"]);
  });
});

describe("queueDebt", () => {
  const pr = { number: 572, title: "t", state: "OPEN", body: BODY };

  it("долг, когда в t нет задач, ссылающихся на PR", () => {
    const [r] = queueDebt([pr], []);
    expect(r.missing).toEqual(["testing", "razobrat"]);
  });

  it("нет долга, когда есть и проверка, и «Разобрать», даже если число другое", () => {
    const tasks = [
      { issue_type: "check", title: "Проверить живьём #572 после выкатки" },
      { issue_type: "task", title: "Разобрать: переброс Гидрае", description: "Из PR #572." },
    ];
    expect(queueDebt([pr], tasks)[0].missing).toEqual([]);
  });

  it("задачи чужого PR не засчитываются", () => {
    const tasks = [{ issue_type: "check", title: "Проверить #571" }, { title: "Разобрать: #571" }];
    expect(queueDebt([pr], tasks)[0].missing).toEqual(["testing", "razobrat"]);
  });

  it("обычная задача по PR не закрывает ни проверку, ни «Разобрать»", () => {
    const tasks = [{ issue_type: "bug", title: "Починить: находка ревью #572" }];
    expect(queueDebt([pr], tasks)[0].missing).toEqual(["testing", "razobrat"]);
  });

  it("ссылка на PR засчитывается и в описании (pull/N, gh-N); #5720 — нет", () => {
    const tasks = [
      { issue_type: "check", title: "Проверить x", description: "PR: https://github.com/o/r/pull/572" },
      { title: "Разобрать: y", description: "PR: https://github.com/o/r/pull/5720" },
    ];
    expect(queueDebt([pr], tasks)[0].missing).toEqual(["razobrat"]);
  });

  it("пункт с уже названным id задачи (t или старый bd) не считается долгом", () => {
    for (const id of ["warhammer-dbc-r2pm", "wdbc-8y8bv"]) {
      const p = { number: 9, body: `## Проверить в Foundry\n- \`${id}\` — уже заведено` };
      expect(queueDebt([p], [])).toEqual([]);
    }
  });

  it("PR без блоков не попадает в отчёт", () => {
    expect(queueDebt([{ number: 1, body: "## Итог" }], [])).toEqual([]);
  });
});
