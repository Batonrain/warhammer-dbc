// Аудит 25.12, порция 3, п.14: лист Орды показывает текст Черт и Талантов (поле benefit).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { hordeRowSummary } from "../../module/sheets/horde-sheet.mjs";

describe("hordeRowSummary", () => {
  it("берёт benefit и снимает разметку", () => {
    expect(hordeRowSummary({ benefit: "<p>+10 к <b>Стойкости</b>&nbsp;против Страха</p>" })).toBe("+10 к Стойкости против Страха");
    expect(hordeRowSummary({})).toBe("");
  });
});
