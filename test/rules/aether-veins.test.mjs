// Отчёт игроков 25.12, п.1: Эфирные Жилы (core стр. 268) и Необременённый с полным именем силы.
import { describe, it, expect } from "vitest";
import { aetherVeinsActive, aetherVeinsSustainRelief } from "../../module/rules/psyker.mjs";
import { talentCoversPower, unburdenedApplies } from "../../module/rules/psyker-talents.mjs";

const implant = (flags = { installed: "spine" }) => ({ type: "implant", name: "Aether Veins / Эфирные Жилы", getFlag: (_s, k) => flags[k] });
const power = (name, sustained, sustainCost) => ({ type: "psychicPower", name, system: { isSustained: sustained, sustainCost } });

describe("Эфирные Жилы", () => {
  it("установлен — прощается самая дорогая поддерживаемая сила", () => {
    const actor = { items: [implant(), power("A / А", true, 1), power("B / Б", true, 2), power("C / В", false, 3)] };
    expect(aetherVeinsActive(actor)).toBe(true);
    expect(aetherVeinsSustainRelief(actor)).toBe(2);
  });
  it("не установлен или ничего не поддерживается — 0", () => {
    expect(aetherVeinsSustainRelief({ items: [implant({}), power("A / А", true, 1)] })).toBe(0);
    expect(aetherVeinsSustainRelief({ items: [implant()] })).toBe(0);
  });
});

describe("Необременённый: сила записана полным двуязычным именем", () => {
  const shield = power("Telekinetic Shield / Телекинетический Щит", false, 1);
  const talent = spec => ({ type: "talent", name: "Unburdened / Необременённый", system: { specialization: spec } });
  it("полное имя, половина и список через запятую — опознаются", () => {
    expect(talentCoversPower(talent("Telekinetic Shield / Телекинетический Щит"), shield)).toBe(true);
    expect(talentCoversPower(talent("Телекинетический Щит"), shield)).toBe(true);
    expect(talentCoversPower(talent("Smite, Telekinetic Shield / Телекинетический Щит"), shield)).toBe(true);
    expect(talentCoversPower(talent("Smite"), shield)).toBe(false);
    expect(unburdenedApplies({ items: [talent("Telekinetic Shield / Телекинетический Щит")] }, shield)).toBe(true);
  });
});
