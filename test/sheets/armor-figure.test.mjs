import { describe, it, expect } from "vitest";
import { armorFigureView } from "../../module/sheets/armor-figure.mjs";

const LOCS = ["head", "leftArm", "body", "rightArm", "leftLeg", "rightLeg"];
const sys = (cover = {}) => ({
  absorption: {
    toughnessBonus: 4,
    armorOnly: Object.fromEntries(LOCS.map(k => [k, 4])),
    ...Object.fromEntries(LOCS.map(k => [k, 8]))
  },
  cover: { ap: 0, ...Object.fromEntries(LOCS.map(k => [k, false])), ...cover }
});
const cells = v => Object.fromEntries(v.rows.flat().map(c => [c.key, c]));

describe("Броня и Поглощение — схема тела (task-1c72)", () => {
  it("ряды: голова / рука-корпус-рука / ноги", () => {
    const v = armorFigureView(sys());
    expect(v.rows.map(r => r.map(c => c.key))).toEqual([["head"], ["leftArm", "body", "rightArm"], ["leftLeg", "rightLeg"]]);
    expect(v.tb).toBe(4);
  });

  it("без укрытия — итог = Поглощение, броня отдельно", () => {
    const c = cells(armorFigureView(sys()));
    expect(c.body).toMatchObject({ total: 8, armor: 4, covered: false });
  });

  it("укрытие 3 на корпус и ноги — только они получают +3", () => {
    const v = armorFigureView(sys({ ap: 3, body: true, leftLeg: true, rightLeg: true }));
    const c = cells(v);
    expect(c.body).toMatchObject({ total: 11, covered: true });
    expect(c.leftLeg.total).toBe(11);
    expect(c.head).toMatchObject({ total: 8, covered: false });
    expect(v.coverAll).toBe(false);
    expect(v.chips.find(ch => ch.key === "body")).toMatchObject({ on: true, name: "system.cover.body" });
  });

  it("укрытие без отметок — прикрыто всё тело", () => {
    const v = armorFigureView(sys({ ap: 2 }));
    expect(v.rows.flat().every(c => c.covered && c.total === 10)).toBe(true);
    expect(v.coverAll).toBe(true);
  });

  it("отметки без AP укрытия ничего не прибавляют", () => {
    const c = cells(armorFigureView(sys({ head: true })));
    expect(c.head).toMatchObject({ total: 8, covered: false });
  });
});
