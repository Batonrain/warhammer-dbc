// test/constants/disorder-iconoclast.test.mjs
// core-10 п.10 (стр. 473, вопрос 29): Иконокласт — тест W+30, «поистине прекрасное» — W+0.
import { describe, it, expect } from "vitest";
import { disorderTestMod, disorderAltEntry, DISORDER_LIBRARY } from "../../module/constants/fear-tables.mjs";

describe("Иконокласт: две ступени теста", () => {
  it("библиотека: W+30 обычно, W+0 поистине прекрасное", () => {
    const e = DISORDER_LIBRARY.find(d => d.name === "Иконокласт");
    expect(e).toMatchObject({ testMod: 30, altTestMod: 0 });
  });
  it("старая копия с testMod 0 тестирует по библиотеке: +30, с галочкой +0", () => {
    const item = { name: "Иконокласт", system: { testMod: 0 } };
    expect(disorderAltEntry(item.name)).toBeTruthy();
    expect(disorderTestMod(item)).toBe(30);
    expect(disorderTestMod(item, true)).toBe(0);
  });
  it("прочие Расстройства — по своему testMod, галочки нет", () => {
    const item = { name: "Болтливость", system: { testMod: 10 } };
    expect(disorderAltEntry(item.name)).toBeNull();
    expect(disorderTestMod(item, true)).toBe(10);
  });
});
