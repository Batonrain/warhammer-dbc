// skillTotalWith: групповой Навык берёт описание из GROUP_SKILLS_DEF (возврат QA тред #24 — Гравишют).
import { describe, it, expect } from "vitest";
import { skillTotalWith, skillTestLabel } from "../../module/combat/mech1-rolls.mjs";

const actor = (groupSkills = {}) => ({ system: { characteristics: { ag: { total: 40 }, int: { total: 30 }, per: { total: 35 } }, groupSkills, skills: {} } });

describe("skillTotalWith — групповой Навык", () => {
  it("Operate (Aeronautica) без обучения — Ag−20, не Int−20", () => {
    expect(skillTotalWith(actor(), { group: "operate", specialty: "aeronautica" })).toBe(20);
  });
  it("Запретные знания без обучения — теста нет", () => {
    expect(skillTotalWith(actor(), { group: "forbiddenLore", specialty: "daemons" })).toBeNull();
  });
  it("есть запись специализации — её итог", () => {
    expect(skillTotalWith(actor({ operate: [{ specialty: "Aeronautica", total: 55 }] }), { group: "operate", specialty: "aeronautica" })).toBe(55);
  });
  it("подпись — английское имя группы", () => {
    expect(skillTestLabel({ group: "operate", specialty: "Aeronautica", mod: 30 })).toBe("Operate (Aeronautica)+30");
  });
});
