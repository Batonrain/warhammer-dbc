// test/rules/flight-combined.test.mjs — Уклонение в полёте Комбинированное с Operate (Aeronautica) (стр. 30).
import { describe, it, expect } from "vitest";
import { flightCombinedDodge, aeronauticaRankBonus } from "../../module/rules/flight-combined.mjs";

const pilot = (alt, operate = []) => ({ system: { movement: { altitude: alt }, characteristics: { ag: { total: 40 } }, groupSkills: { operate } } });
describe("Уклонение в полёте", () => {
  it("на земле — обычное", () => { expect(flightCombinedDodge(pilot("landed"), { threshold: 50, rankBonus: 10 })).toBeNull(); });
  it("Aeronautica не изучена: −20 → Порог меньший из двух", () => {
    const r = flightCombinedDodge(pilot("low"), { threshold: 50, rankBonus: 10 });   // A40 + Dodge+10 = 50
    expect(r.aero).toBe(20);                                                           // A40 −20, те же моды
    expect(r.threshold).toBe(20);
  });
  it("Aeronautica +10 выше Уклонения — Порог Уклонения", () => {
    const op = [{ specialty: "Aeronautica", total: 60 }];
    expect(aeronauticaRankBonus(pilot("high", op))).toBe(20);
    expect(flightCombinedDodge(pilot("high", op), { threshold: 50, rankBonus: 10 }).threshold).toBe(50);
  });
});
