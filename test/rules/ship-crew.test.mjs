// Экипаж корабля (Книга Пустоты v4, гл. VI, V5-11).
import { describe, it, expect } from "vitest";
import { crewPenalties, mutinyThresholdsCrossed, crippledStrength } from "../../module/rules/ship-crew.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";

describe("пороги экипажа", () => {
  it("полный экипаж — без штрафов", () => {
    expect(crewPenalties(100, 100)).toMatchObject({ mn: 0, dt: 0, bs: 0, command: 0, commandF: 0, crewTasks: 0, crippled: false, noBoarding: false });
  });
  it("«становится»/«вырастает до» заменяет, остальное складывается", () => {
    expect(crewPenalties(100, 60)).toMatchObject({ bs: -5, command: -5 });
    expect(crewPenalties(100, 40)).toMatchObject({ bs: -10, command: -15, mn: -10 });
    expect(crewPenalties(100, 10)).toMatchObject({ command: -30, mn: -20, dt: -10, spdHalf: true, noBoarding: true });
    expect(crewPenalties(50, 100)).toMatchObject({ mn: -10, crewTasks: -5, commandF: 0 });
    expect(crewPenalties(10, 100)).toMatchObject({ crewTasks: -25, commandF: -5, crippled: true, noBoarding: true });
  });
  it("бунт: только пороги 70/40/10, пересечённые вниз", () => {
    expect(mutinyThresholdsCrossed(75, 70)).toEqual([70]);
    expect(mutinyThresholdsCrossed(90, 5)).toEqual([70, 40, 10]);
    expect(mutinyThresholdsCrossed(40, 35)).toEqual([]);
    expect(mutinyThresholdsCrossed(30, 50)).toEqual([]);
  });
  it("полуразрушенный: S орудий вдвое вверх", () => {
    expect([crippledStrength(3, true), crippledStrength(3, false)]).toEqual([2, 3]);
  });
});

describe("штрафы экипажа на корабле", () => {
  const hull = { type: "shipHull", system: { sp: 0, shipProps: [], hull: { spaceMax: 40, powerGen: 40, hullIntegrity: 30 }, chars: { speed: 8, manoeuvrability: 20, detection: 20, armour: 18 } } };
  const derive = (cp, cm, hi = 30) => { const s = { hullIntegrity: { value: hi, max: 30 }, crew: { population: cp, morale: cm } }; prepareShipDerived([hull], s); return s.derived; };
  it("целый корабль с полным экипажем — профиль Корпуса", () => {
    expect(derive(100, 100).chars).toMatchObject({ speed: 8, manoeuvrability: 20, detection: 20 });
  });
  it("CM 10: MN −20, DT −10, SPD вдвое", () => {
    expect(derive(100, 10).chars).toMatchObject({ speed: 4, manoeuvrability: 0, detection: 10 });
  });
  it("CP 20 — полуразрушен: MN −10 (и −10 за CP 50), DT −10, SPD вдвое", () => {
    const d = derive(20, 100);
    expect(d.crippled).toBe(true);
    expect(d.chars).toMatchObject({ speed: 4, manoeuvrability: 0, detection: 10 });
  });
  it("HI 0 — полуразрушен", () => {
    expect(derive(100, 100, 0)).toMatchObject({ crippled: true });
  });
});
