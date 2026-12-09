// test/rules/arc-button.test.mjs — кнопка Дуги помнит остаток (пачка Г п.12, макет одобрен Сергеем 30.11).
import { describe, it, expect } from "vitest";
import { arcButtonState, arcUsedCount, arcUsedKey } from "../../module/rules/arc-extra.mjs";

describe("Кнопка Дуги", () => {
  it("три состояния: ×2 → осталась 1 из 2 → израсходованы", () => {
    expect(arcButtonState(2, 0, "выберите цель").label).toBe("⚡ Дуга ×2: выберите цель");
    expect(arcButtonState(2, 1)).toMatchObject({ disabled: false, left: 1, label: "⚡ Дуга: осталась 1 из 2 — выберите цель" });
    expect(arcButtonState(2, 2)).toMatchObject({ disabled: true, left: 0, label: "⚡ Дуги израсходованы (2 из 2)" });
  });
  it("счёт по флагам сообщения подряд", () => {
    const set = new Set([arcUsedKey(0), arcUsedKey(1)]);
    expect(arcUsedCount(k => set.has(k))).toBe(2);
    expect(arcUsedCount(() => false)).toBe(0);
  });
});

// Возврат QA 01.12 (2-06dd): вторая Дуга била ту же цель, что и первая — список
// поражённых жил только на кнопке, а отметка «дуга отработана» перерисовывала
// карточку и стирала его. Теперь поражённые хранятся во флаге сообщения по
// исходной цели: «исключая персонажей, что уже получали попадание от дуги с этой цели».
import { arcHitsFor, arcHitsWith, ARC_HITS_FLAG } from "../../module/rules/arc-extra.mjs";
describe("Дуга: поражённые по исходной цели", () => {
  it("вторая дуга с той же цели исключает первую жертву; с другой цели — нет", () => {
    let map = {};
    map = arcHitsWith(map, "src1", "v1");
    expect(arcHitsFor(map, "src1")).toEqual(["v1"]);
    expect(arcHitsFor(map, "src2")).toEqual([]);
    map = arcHitsWith(map, "src1", "v2");
    expect(arcHitsFor(map, "src1")).toEqual(["v1", "v2"]);
    expect(arcHitsWith(map, "src1", "v1")).toEqual(map);
  });
  it("кнопка читает и пишет флаг сообщения", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("module/hooks.mjs", "utf8");
    expect(ARC_HITS_FLAG).toBe("arcHits");
    expect(src).toMatch(/arcHitsFor\(arcHitMap\(\), primaryToken\.id\)/);
    expect(src).toMatch(/arcHitsWith\(arcHitMap\(\), primaryToken\.id, target\.id\)/);
  });
});
