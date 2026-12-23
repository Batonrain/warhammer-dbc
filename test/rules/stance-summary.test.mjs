// test/rules/stance-summary.test.mjs
// Ячейка Стойки на «Бое»: плюсы и минусы собираются из полей MELEE_STANCES.

import { describe, it, expect } from "vitest";
import { stanceSummary } from "../../module/rules/stance-summary.mjs";
import { MELEE_STANCES } from "../../module/constants/combat.mjs";

const lines = (key, side) => stanceSummary(MELEE_STANCES[key])[side].map(x => `${x.name} ${x.num}`.trim());

describe("сводка Стойки", () => {
  it("Стандартная пуста", () => {
    expect(stanceSummary(MELEE_STANCES.standard)).toEqual({ plus: [], minus: [], rule: "" });
  });

  it("Агрессивная: штраф цели к Избеганию — плюс персонажа, потеря Реакции — минус", () => {
    expect(lines("aggressive", "plus")).toEqual(["WS +10", "Избегание цели −10"]);
    expect(lines("aggressive", "minus")).toEqual(["Реакция −1"]);
    expect(stanceSummary(MELEE_STANCES.aggressive).rule).toBe(MELEE_STANCES.aggressive.shortDesc);
  });

  it("Защитная: «без Натиска» не дублирует «атака только при щите»", () => {
    expect(lines("defensive", "plus")).toEqual(["Удары по вам −20", "Реакция +1"]);
    expect(lines("defensive", "minus")).toEqual(["Атака только при щите"]);
  });

  it("Прикрывающая: по персонажу бьют легче, по союзнику труднее", () => {
    expect(lines("covering", "plus")).toEqual(["Удары по союзнику −20"]);
    expect(lines("covering", "minus")).toEqual(["Удары по вам +20"]);
  });

  it("Частокол: оба запрета, полного текста не нужно", () => {
    expect(lines("rapidstrike", "minus")).toEqual(["Без Натиска", "Без Бега"]);
    expect(stanceSummary(MELEE_STANCES.rapidstrike).rule).toBe("");
  });

  // Правила без своего поля вписаны рядом со Стойкой руками: число обязано
  // стоять и в её тексте, иначе ячейка и подсказка скажут разное.
  it("числа из summary есть в тексте Стойки", () => {
    for (const [key, s] of Object.entries(MELEE_STANCES))
      for (const [name, n] of [...(s.summary?.plus ?? []), ...(s.summary?.minus ?? [])])
        expect(s.shortDesc, `${key}: ${name} ${n}`).toContain(n);
  });
});
