// Вольтагейст Щит / Капелла / Риза / Воздаяние (core-7 п.6, Мотивотеургия).
// Чистая часть — rules/voltagheist.mjs; проводка с конвейером щита —
// test/combat/voltagheist.test.mjs.
import { describe, it, expect } from "vitest";
import {
  voltagheistRating, useVestments, voltagheistProfile, voltagheistBlockCost,
  chargesAfterBlock, voltagheistCharges, voltagheistActivationBlock, chapelExpired, chapelMark,
  VOLTAGHEIST_CHARGES_FLAG, MAX_CHARGES
} from "../../module/rules/voltagheist.mjs";

const tp = (name, sys = {}) => ({ type: "techPower", name, system: sys });
const SHIELD = (sustained = true) => tp("Voltagheist Shield / Вольтагейст Щит", { sustained });
const CHAPEL = tp("Voltagheist Chapel / Вольтагейст Капелла");
const RETR = tp("Voltagheist Retribution / Вольтагейст Воздаяние");
const VEST = tp("Voltagheist Vestments / Вольтагейст Риза");
const priest = ({ int = 45, items = [], charges } = {}) => ({
  system: { characteristics: { int: { total: int, bonus: Math.floor(int / 10) } } },
  items,
  flags: charges == null ? {} : { "warhammer-dbc": { [VOLTAGHEIST_CHARGES_FLAG]: charges } }
});

describe("Вольтагейст: рейтинг купола", () => {
  it("½I (окр.▲) + 10", () => {
    expect(voltagheistRating(45)).toBe(33);
    expect(voltagheistRating(40)).toBe(30);
  });
  it("с Ризой — I, и Риза включается, только когда выгоднее", () => {
    expect(voltagheistRating(45, { vestments: true })).toBe(45);
    expect(useVestments(45, true)).toBe(true);
    expect(useVestments(20, true)).toBe(false);   // 20 против 20 — смысла нет
    expect(useVestments(45, false)).toBe(false);
    expect(voltagheistProfile({ kind: "shield" }, priest({ int: 45, items: [VEST] }))).toEqual({ rating: 45, vestments: true });
    expect(voltagheistProfile({ kind: "shield" }, priest({ int: 45 }))).toEqual({ rating: 33, vestments: false });
  });
});

describe("Вольтагейст: цена отражения", () => {
  it("Щит — 1 ⚡, Компенсатор (0); Капелла — Компенсатор (1)", () => {
    expect(voltagheistBlockCost({ kind: "shield" })).toEqual({ energy: 1, compX: 0, free: false });
    expect(voltagheistBlockCost({ kind: "chapel", freeBlock: false })).toEqual({ energy: 1, compX: 1, free: false });
  });
  it("первое отражение Капеллы бесплатно", () => {
    expect(voltagheistBlockCost({ kind: "chapel", freeBlock: true }).free).toBe(true);
  });
  it("Риза: цена и Компенсатор +1", () => {
    expect(voltagheistBlockCost({ kind: "shield" }, { vestments: true })).toEqual({ energy: 2, compX: 1, free: false });
  });
});

describe("Вольтагейст Воздаяние: заряды", () => {
  it("+1 за отражение Щитом, до 5; Капелла зарядов не даёт", () => {
    expect(chargesAfterBlock(0, "shield")).toBe(1);
    expect(chargesAfterBlock(MAX_CHARGES, "shield")).toBe(MAX_CHARGES);
    expect(chargesAfterBlock(2, "chapel")).toBe(2);
    expect(voltagheistCharges(priest({ charges: 9 }))).toBe(MAX_CHARGES);
  });
});

describe("Вольтагейст: когда нельзя активировать", () => {
  it("Капелла — без Щита в Процессах нельзя", () => {
    expect(voltagheistActivationBlock(priest({ items: [SHIELD(false)] }), CHAPEL)).toMatch(/Щитом в Процессах/);
    expect(voltagheistActivationBlock(priest({ items: [SHIELD(true)] }), CHAPEL)).toBe("");
  });
  it("Воздаяние — без зарядов нельзя", () => {
    expect(voltagheistActivationBlock(priest({ charges: 0 }), RETR)).toMatch(/нет зарядов/);
    expect(voltagheistActivationBlock(priest({ charges: 2 }), RETR)).toBe("");
  });
  it("прочие чудеса не задевает", () => {
    expect(voltagheistActivationBlock(priest(), SHIELD(false))).toBe("");
  });
});

describe("Вольтагейст Капелла: срок", () => {
  it("в бою — пока жив бой; бой удалён — истёк", () => {
    const m = chapelMark("Actor.p", { combatId: "C1" });
    expect(chapelExpired(m, { combatExists: id => id === "C1" })).toBe(false);
    expect(chapelExpired(m, { combatExists: () => false })).toBe(true);
  });
  it("вне боя — одно отражение и не дольше Раунда игрового времени", () => {
    const m = chapelMark("Actor.p", { worldTime: 100 });
    expect(m.oneShot).toBe(true);
    expect(chapelExpired(m, { worldTime: 105 })).toBe(false);
    expect(chapelExpired(m, { worldTime: 107 })).toBe(true);
    expect(chapelExpired({ ...m, freeBlock: false }, { worldTime: 100 })).toBe(true);
  });
  it("Щит (не Капелла) не истекает", () => {
    expect(chapelExpired({ kind: "shield" }, {})).toBe(false);
  });
});
