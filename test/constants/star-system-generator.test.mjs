// Генератор звёздной системы: выбор МИ соблюдается, миры аборигенов фракции не занимают (приёмка #611).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { generateSystem, ruinUpdate } from "../../module/constants/star-system.mjs";

const many = (o, n = 250) => Array.from({ length: n }, () => generateSystem(o).bodies).flat();

describe("генератор системы", () => {
  it("«Необитаемая» — ни фракций, ни аборигенов", () => {
    const bodies = many({ inhabitants: ["uninhabited"] });
    expect(bodies.filter(b => b.system.population?.species || /Разумные обитатели/.test(b.system.gmNotes || ""))).toEqual([]);
  });
  it("«Планеты с жизнью: Нет» — ни фауны, ни экзотики, ни аборигенов", () => {
    const bodies = many({ inhabitants: ["uninhabited"], life: "none" });
    expect(bodies.filter(b => b.system.exotic || /Фауна/.test(b.system.notes || "") || b.system.population?.species)).toEqual([]);
  });
  it("экзотическая жизнь случается сама — у гигантов и миров без пригодной атмосферы", () => {
    const exotic = many({ inhabitants: ["uninhabited"] }, 600).filter(b => b.system.exotic);
    expect(exotic.length).toBeGreaterThan(0);
    expect(exotic.every(b => b.system.bodyType === "gasGiant" || !["tainted", "pure"].includes(b.system.atmosphereType))).toBe(true);
  });
  it("уничтоженная цивилизация не платит десятину и теряет класс мира", () => {
    expect(ruinUpdate({ bodyType: "planet", presence: "улей-город", worldClass: "hive", tithe: "exactisPrima", population: { species: "люди", size: "миллиарды" } }))
      .toMatchObject({ "system.worldClass": "", "system.tithe": "" });
  });
});
