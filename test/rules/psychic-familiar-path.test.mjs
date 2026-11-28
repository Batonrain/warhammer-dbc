// test/rules/psychic-familiar-path.test.mjs — Путь «Псайбер-Фамильяр» (книга стр. 291, core-5 п.8):
// фамильяр не дальше W м, не для дальности «сам».
import { describe, it, expect } from "vitest";
import { familiarPathBlock } from "../../module/rules/psychic-vessel.mjs";

describe("familiarPathBlock", () => {
  it("в пределах W м — можно", () => expect(familiarPathBlock({ range: "PR×10м", distM: 30, wTotal: 40, hasVessel: true })).toBe(""));
  it("дальше W м — нельзя", () => expect(familiarPathBlock({ range: "PR×10м", distM: 45, wTotal: 40, hasVessel: true })).toMatch(/дальше W м/));
  it("дальность «сам» — нельзя", () => expect(familiarPathBlock({ range: "Сам", distM: 1, wTotal: 40, hasVessel: true })).toMatch(/сам/));
  it("фамильяр не назначен носителем или нет измерения — не отказываем (сверяет стол)", () => {
    expect(familiarPathBlock({ range: "PR×10м", hasVessel: false })).toBe("");
    expect(familiarPathBlock({ range: "PR×10м", distM: null, wTotal: 40, hasVessel: true })).toBe("");
  });
});
