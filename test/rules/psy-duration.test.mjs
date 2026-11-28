// test/rules/psy-duration.test.mjs
//
// Срок у психосил без поддержания (core-6 п.1). Записи Конструктора на силе
// работали только пока она поддерживается (apps/effects.mjs). Теперь успешная
// манифестация силы со сроком (поле activeDuration/activeUnit или Тип
// «Длительное (X)», книга стр. 289: «X Раундов без поддержания») включает её
// на этот срок; по истечении эффекты гаснут сами.

import { describe, it, expect } from "vitest";
import { psyDurationFor, psyTimedState, psyTimedActive, PSY_TIMED_FLAG } from "../../module/rules/psy-duration.mjs";

describe("psyDurationFor", () => {
  it("поле силы: формула от эPR и единица", () => {
    expect(psyDurationFor({ activeDuration: "PR", activeUnit: "round" }, 4)).toEqual({ amount: 4, unit: "round" });
    expect(psyDurationFor({ activeDuration: "2*PR", activeUnit: "minute" }, 3)).toEqual({ amount: 6, unit: "minute" });
  });
  it("Тип «Длительное (X)» из текста силы, если поле пустое", () => {
    expect(psyDurationFor({ effect: "Тип: Длительное (PR), Призыв" }, 5)).toEqual({ amount: 5, unit: "round" });
    expect(psyDurationFor({ effect: "Тип: Длительное (3)" }, 5)).toEqual({ amount: 3, unit: "round" });
  });
  it("без срока — null", () => {
    expect(psyDurationFor({ effect: "Тип: Атака" }, 5)).toBeNull();
    expect(psyDurationFor({ activeDuration: "0" }, 5)).toBeNull();
  });
});

describe("состояние срока", () => {
  it("Раунды — по бою: ровно N Раундов до того же Хода, в чужом бою гаснет", () => {
    const st = psyTimedState({ amount: 3, unit: "round" }, { worldTime: 0, combat: { id: "c1", round: 2, turn: 1 } });
    const item = { flags: { "warhammer-dbc": { [PSY_TIMED_FLAG]: st } } };
    expect(psyTimedActive(item, { combat: { id: "c1", round: 4, turn: 3 } })).toBe(true);
    expect(psyTimedActive(item, { combat: { id: "c1", round: 5, turn: 0 } })).toBe(true);
    expect(psyTimedActive(item, { combat: { id: "c1", round: 5, turn: 1 } })).toBe(false);
    expect(psyTimedActive(item, { combat: { id: "c2", round: 3, turn: 0 } })).toBe(false);
  });
  it("вне боя Раунды считаются по Летоисчислению (6 с)", () => {
    const st = psyTimedState({ amount: 3, unit: "round" }, { worldTime: 100, combat: null });
    const item = { flags: { "warhammer-dbc": { [PSY_TIMED_FLAG]: st } } };
    expect(psyTimedActive(item, { worldTime: 117, combat: null })).toBe(true);
    expect(psyTimedActive(item, { worldTime: 118, combat: null })).toBe(false);
  });
  it("минуты — по Летоисчислению", () => {
    const st = psyTimedState({ amount: 2, unit: "minute" }, { worldTime: 0, combat: null });
    const item = { flags: { "warhammer-dbc": { [PSY_TIMED_FLAG]: st } } };
    expect(psyTimedActive(item, { worldTime: 119 })).toBe(true);
    expect(psyTimedActive(item, { worldTime: 120 })).toBe(false);
  });
});
