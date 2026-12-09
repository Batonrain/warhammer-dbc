// core-6 п.4: одно Касание в Раунд.
import { describe, it, expect } from "vitest";
import { isTouchPower, touchUsedThisRound } from "../../module/rules/psy-touch.mjs";

describe("одно Касание в Раунд", () => {
  it("Касание — по типу силы или дополнительному типу", () => {
    expect(isTouchPower({ powerType: "touch" })).toBe(true);
    expect(isTouchPower({ powerType: "change", extraTypes: [{ type: "touch" }] })).toBe(true);
    expect(isTouchPower({ powerType: "attack", extraTypes: ["shoot"] })).toBe(false);
  });
  it("тот же бой и Раунд — занято; другой Раунд, другой бой, вне боя — свободно", () => {
    const mark = { combatId: "c1", round: 3 };
    expect(touchUsedThisRound(mark, { id: "c1", round: 3 })).toBe(true);
    expect(touchUsedThisRound(mark, { id: "c1", round: 4 })).toBe(false);
    expect(touchUsedThisRound(mark, { id: "c2", round: 3 })).toBe(false);
    expect(touchUsedThisRound(mark, null)).toBe(false);
  });
});

// Ответ Аудита 28.11 (книга стр. 289): ограничение — по ТИПУ «Касание», не по
// дальности. У 11 сил книги тип «Касание» был потерян в паке — возвращён
// дополнительным типом; «Зов» (дальность Касание, тип Призыв) не Касание.
import { packDocuments } from "../support/pack-docs.mjs";
describe("силы с типом «Касание» по книге", () => {
  const docs = packDocuments("psychic-powers", "psychicPower").map(x => x.doc);
  const touch = docs.filter(d => isTouchPower(d.system)).map(d => d.name);
  it.each([
    "Static Charge", "Burning Wrath", "Anchor", "Chariot", "Icy Veins", "Addorelehorn",
    "Clock Is Ticking", "Phoenix Revive", "Denial of Death", "Ynnead’s Gift"
  ])("%s — Касание", en => {
    expect(touch.some(n => n.startsWith(en + " /"))).toBe(true);
  });
  it("Прикосновение Иши: Касание у Мирового Певца (PR 8), не у Рун Судьбы (PR×10 м)", () => {
    const isha = docs.filter(d => d.name.startsWith("Isha's Touch"));
    expect(isha.filter(d => isTouchPower(d.system)).map(d => d.system.prRequired)).toEqual([8]);
  });
  it("Зов (дальность Касание, тип Призыв) — не Касание", () => {
    expect(touch.some(n => n.startsWith("Call /"))).toBe(false);
  });
});
