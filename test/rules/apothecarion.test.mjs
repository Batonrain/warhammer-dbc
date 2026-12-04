// Апотекарион (core стр. 261) — rules/apothecarion.mjs.
import { describe, it, expect } from "vitest";
import { apothecarionBonuses, apothecarionRules } from "../../module/rules/apothecarion.mjs";

const apo = (availability, quality = "common") => ({ system: { availability, quality }, flags: { "warhammer-dbc": { apothecarion: true } } });

describe("Апотекарион", () => {
  it("таблица по Редкости и Качество", () => {
    expect(apothecarionBonuses(apo(1))).toEqual({ tier: 1, medicae: 10, chem: 10, implants: 0 });
    expect(apothecarionBonuses(apo(3, "good"))).toEqual({ tier: 3, medicae: 60, chem: 40, implants: 30 });
    expect(apothecarionBonuses(apo(5, "poor"))).toEqual({ tier: 5, medicae: 80, chem: 40, implants: 30 });
    expect(apothecarionBonuses(apo(9)).tier).toBe(5);
    expect(apothecarionBonuses(apo(-3)).tier).toBe(1);
  });
  it("галочки, нулевые не выдаются", () => {
    const rules = apothecarionRules({ items: [apo(1)] });
    expect(rules.map(r => r.effects[0].target)).toEqual(["skill:medicae", "skill:scholasticlore", "skill:trade"]);
    expect(rules.every(r => r.effects[0].askOnly)).toBe(true);
    expect(apothecarionRules({ items: [] })).toEqual([]);
  });
  it("из нескольких — лучший", () => {
    const rules = apothecarionRules({ items: [apo(1), apo(4)] });
    expect(rules[0].effects[0].value).toBe(70);
  });
});
