// test/rules/cellular-control.test.mjs — Клеточный Контроль (стр. 332): выбранные при касте
// иммунитеты выдаются возможностями, пока сила поддерживается.
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import "../../module/rules/sources.mjs";
import { cellularChoiceLimit, normalizeCellularChoice, cellularControlRules } from "../../module/rules/cellular-control.mjs";
import { hasRuleFlag } from "../../module/rules/flags.mjs";
import { fatiguePenalty } from "../../module/rules/situational.mjs";
import { vacuumApplies } from "../../module/rules/vacuum.mjs";
import { temperatureImmunity } from "../../module/combat/temperature-hazard.mjs";
import { diseaseResistReroll } from "../../module/rules/squat-traits.mjs";

const power = (choice, on = true) => ({ id: "cc", type: "psychicPower", name: "Cellular Control / Клеточный Контроль",
  system: { isSustained: on }, flags: { "warhammer-dbc": { cellularChoice: choice } } });
const actor = (items, fatigue = 0) => ({ type: "character", items, system: { fatigue: { value: fatigue }, characteristics: { t: { bonus: 4 } } } });

describe("Клеточный Контроль", () => {
  it("лимит: 1, на 5+ Успехов — 2; лишнее и неизвестное отрезается", () => {
    expect(cellularChoiceLimit(4)).toBe(1);
    expect(cellularChoiceLimit(5)).toBe(2);
    expect(normalizeCellularChoice(["fatigue", "x", "vacuum", "breath"], 5)).toEqual(["fatigue", "vacuum"]);
  });
  it("поддерживается — возможности есть; снято — нет", () => {
    expect(cellularControlRules(actor([power(["vacuum"])]))).toHaveLength(1);
    expect(cellularControlRules(actor([power(["vacuum"], false)]))).toHaveLength(0);
  });
  it("Усталость: штрафа нет", () => {
    expect(fatiguePenalty(actor([power(["fatigue"])], 3), "ws")).toBe(0);
  });
  it("вакуум: тест не применяется", () => {
    expect(vacuumApplies(actor([power(["vacuum"])]))).toBe(false);
  });
  it("холод и жара: иммунитет", () => {
    expect(temperatureImmunity(actor([power(["temperature"])]), "hot")).not.toBe("");
  });
  it("яды и заражение: poison.immune и переброс заражения", () => {
    const a = actor([power(["poison"])]);
    expect(hasRuleFlag(a, "poison.immune")).toBe(true);
    expect(diseaseResistReroll(a)?.mode).toBe("keepBest");
  });
  it("Спринт: Талант и бег без Усталости", () => {
    const a = actor([power(["sprint"])]);
    expect(hasRuleFlag(a, "speed.core.sprint")).toBe(true);
    expect(hasRuleFlag(a, "fatigue.noRunFatigue")).toBe(true);
  });
});
