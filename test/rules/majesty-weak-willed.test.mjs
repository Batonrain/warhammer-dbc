// test/rules/majesty-weak-willed.test.mjs — Величие действует только на слабовольных
// (W.b цели не выше ½PR; решение Аудита 29.11): порог от эPR каста в when правила.
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";

const src = packDocById("packs-src/psychic-powers/ФУНДАМЕНТАЛЬНЫЕ_ДИСЦИПЛИНЫ/ТЕЛЕПАТИЯ/Мезмеризм", "252l8KXdXjGBoozJ");

describe("Величие", () => {
  it("запись пака помечена «только на слабовольных»", () => {
    expect(src.flags["warhammer-dbc"].mechanics[0].entries[0].when.targetWbMaxHalfPr).toBe(true);
  });
  it("правило несёт порог W.b = ½ эPR каста (вниз)", () => {
    const item = { ...src, id: "maj", system: { ...src.system, sustainedEpr: 7, isSustained: true },
      getFlag: (ns, k) => src.flags[ns]?.[k] };
    const rule = rulesFromItemMechanics([item]).find(r => r.effects?.some(e => e.kind === "rollBonus"));
    expect(rule.when.targetWbMax).toBe(3);
  });
});
