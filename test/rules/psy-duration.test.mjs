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

describe("книжные варианты «Длительное (…)» в тексте сил", () => {
  const d = (txt, epr = 4, ctx = {}) => psyDurationFor({ effect: `Тип: ${txt}` }, epr, ctx);
  it("единицы: Раундов, Хода, минут, часов, Дней", () => {
    expect(d("Длительное (PR Раундов)")).toEqual({ amount: 4, unit: "round" });
    expect(d("Длительное (3 Хода)")).toEqual({ amount: 3, unit: "round" });
    expect(d("Длительное (PR минут)")).toEqual({ amount: 4, unit: "minute" });
    expect(d("Длительное (PR часов)")).toEqual({ amount: 4, unit: "hour" });
    expect(d("Длительное (PR Дней)")).toEqual({ amount: 4, unit: "day" });
  });
  it("формулы: 2×PR, PR+1, ½PR окр.▲, Успехи, ½ Успехи окр.▲, ½ Cor.b окр.▼", () => {
    expect(d("Длительное (2×PR Раундов)").amount).toBe(8);
    expect(d("Длительное (PR+1 Раундов)").amount).toBe(5);
    expect(d("Длительное (½PR Ходов окр.▲)", 5).amount).toBe(3);
    expect(d("Длительное (Успехи Раундов)", 4, { deg: 3 }).amount).toBe(3);
    expect(d("Длительное (½ Успехи Раундов окр.▲)", 4, { deg: 3 }).amount).toBe(2);
    expect(d("Длительное (½ Cor.b окр.▼ Раундов)", 4, { cor: 5 }).amount).toBe(2);
  });
  it("«Особое» и «W.b Дней/Недель/Месяцев» — срок решает стол (null)", () => {
    expect(d("Длительное (Особое)")).toBeNull();
    expect(d("Длительное (W.b Дней/Недель/Месяцев)")).toBeNull();
  });
});

// core-6 6a: формулы записей психосилы («pr») — от эPR каста (Stonewalker: Burrower (PR)).
import { mechItemRollData } from "../../module/rules/mech-formula.mjs";
describe("mechItemRollData", () => {
  const actor = { system: { characteristics: {}, psyker: { rating: 3 } } };
  it("психосила с эPR каста — pr = эPR; без каста и у прочих предметов — бPR", () => {
    expect(mechItemRollData(actor, { type: "psychicPower", system: { sustainedEpr: 6 } }).pr).toBe(6);
    expect(mechItemRollData(actor, { type: "psychicPower", system: { sustainedEpr: null } }).pr).toBe(3);
    expect(mechItemRollData(actor, { type: "trait", system: { rating: 2 } })).toMatchObject({ pr: 3, rating: 2 });
  });
});

// Sahara task-3d2b: срок считается по бою, где стоит псайкер, а не по бою просматриваемой сцены.
import { combatOfCaster } from "../../module/rules/psy-duration.mjs";
describe("Бой псайкера на неактивной сцене", () => {
  it("находит начатый бой с псайкером среди участников", () => {
    const actor = { id: "a1" };
    const other = { id: "c1", started: true, combatants: [{ actorId: "zz" }] };
    const mine = { id: "c2", started: true, combatants: [{ actorId: "a1" }] };
    expect(combatOfCaster(actor, [other, mine], other)).toBe(mine);
  });
  it("нет боя с ним — текущий начатый или null", () => {
    expect(combatOfCaster({ id: "a1" }, [], null)).toBeNull();
  });
});
