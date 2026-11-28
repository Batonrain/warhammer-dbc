// test/rules/psy-learn.test.mjs
//
// Изучение психосил (книга стр. 293, core-5 п.9): бPR не ниже требуемого PR;
// Фокус Дисциплины — без наставника; Тауматургия — по Forbidden Lore
// (Psykers), не Фокусом; Колдовство и Демонология — не Фокусом, не-Хаосит
// получает 1 Порчи за изучение Колдовства; Высшее Колдовство — только без
// Покровительства и только Хаосит; Божественные — только с Покровительством
// этого бога. Иначе — наставник или литература (решает ГМ, окно спрашивает).

import { describe, it, expect } from "vitest";
import { psyLearnVerdict } from "../../module/rules/psy-learn.mjs";

const actor = ({ pr = 3, focus = [], alignment = "heretic", patron = "", lorePsykers = false } = {}) => ({
  items: [],
  system: {
    psyker: { rating: pr, focusDisciplines: focus }, alignment, patronGod: patron,
    groupSkills: { forbiddenLore: lorePsykers ? [{ specialty: "Psykers", rank: "knows" }] : [] }
  }
});
const power = (discipline, prRequired = 1) => ({ type: "psychicPower", name: "Сила", system: { discipline, prRequired } });

describe("psyLearnVerdict", () => {
  it("бPR ниже требуемого — отказ", () => {
    expect(psyLearnVerdict(actor({ pr: 3 }), power("telepathy", 5)).block).toMatch(/бPR 3/);
    expect(psyLearnVerdict(actor({ pr: 5, focus: ["telepathy"] }), power("telepathy", 5)).block).toBeNull();
  });
  it("Фокус Дисциплины — без наставника; чужая дисциплина — нужен наставник", () => {
    expect(psyLearnVerdict(actor({ focus: ["telepathy"] }), power("telepathy")).needMentor).toBe(false);
    expect(psyLearnVerdict(actor({ focus: ["telepathy"] }), power("pyromancy")).needMentor).toBe(true);
  });
  it("Колдовство: не Фокусом; не-Хаосит +1 Порчи", () => {
    const loyal = psyLearnVerdict(actor({ focus: ["sorcery"], alignment: "loyal" }), power("sorcery"));
    expect(loyal).toMatchObject({ block: null, needMentor: true, corruption: 1 });
    expect(psyLearnVerdict(actor({ alignment: "heretic" }), power("sorcery")).corruption).toBe(0);
  });
  it("Высшее Колдовство: только Хаосит без Покровительства", () => {
    expect(psyLearnVerdict(actor({ alignment: "loyal" }), power("highSorcery")).block).toMatch(/не-Хаосит/);
    expect(psyLearnVerdict(actor({ patron: "tzeentch" }), power("highSorcery")).block).toMatch(/Покровительств/);
    expect(psyLearnVerdict(actor({ patron: "" }), power("highSorcery")).block).toBeNull();
  });
  it("Божественная дисциплина — только с Покровительством этого бога", () => {
    expect(psyLearnVerdict(actor({ patron: "nurgle" }), power("tzeentch")).block).toMatch(/Тзинч/);
    expect(psyLearnVerdict(actor({ patron: "tzeentch", focus: ["tzeentch"] }), power("tzeentch")).block).toBeNull();
  });
  it("Тауматургия: Forbidden Lore (Psykers) вместо наставника", () => {
    expect(psyLearnVerdict(actor({ lorePsykers: true }), power("thaumaturgy")).needMentor).toBe(false);
    const v = psyLearnVerdict(actor({ focus: ["thaumaturgy"] }), power("thaumaturgy"));
    expect(v.needMentor).toBe(true);
  });
  it("Демонология — не Фокусом", () => {
    expect(psyLearnVerdict(actor({ focus: ["daemonology"] }), power("daemonology")).needMentor).toBe(true);
  });
});
