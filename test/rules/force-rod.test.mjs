// Психосиловой Жезл (core стр. 262) — rules/force-rod.mjs.
import { describe, it, expect } from "vitest";
import {
  armedForceRod, rodCapacity, rodStoreRefusal, rodStoreState, rodRemoveState, rodCanDischarge, rodDischargeOpts, rodState
} from "../../module/rules/force-rod.mjs";

const NS = "warhammer-dbc";
const rod = ({ quality = "common", armed = true, stored = [], inBag = false } = {}) => ({
  system: { quality, stored: inBag }, flags: { [NS]: { forceRodItem: true, forceRod: { armed, stored } } }
});
const entry = (powerUuid = "P1", epr = 4) => ({ powerUuid, powerName: "Смайт", deg: 2, epr, psykerUuid: "Actor.a", psykerName: "А" });

describe("Психосиловой Жезл", () => {
  it("взведённый жезл в руке со свободным местом — для манифестации", () => {
    expect(armedForceRod({ items: [rod()] })).not.toBeNull();
    expect(armedForceRod({ items: [rod({ armed: false })] })).toBeNull();
    expect(armedForceRod({ items: [rod({ inBag: true })] })).toBeNull();
    expect(armedForceRod({ items: [rod({ stored: [entry()] })] })).toBeNull();
    expect(armedForceRod({ items: [rod({ quality: "best", stored: [entry()] })] })).not.toBeNull();
  });
  it("вместимость: Best — 2, остальные — 1", () => {
    expect(["poor", "common", "good", "best"].map(q => rodCapacity({ system: { quality: q } }))).toEqual([1, 1, 1, 2]);
  });
  it("Poor — только эPR ≤ 5; Best — только разные силы", () => {
    expect(rodStoreRefusal(rod({ quality: "poor" }), { epr: 6 })).toMatch(/эPR 5/);
    expect(rodStoreRefusal(rod({ quality: "poor" }), { epr: 5 })).toBe("");
    expect(rodStoreRefusal(rod({ quality: "best", stored: [entry("P1")] }), { powerUuid: "P1", epr: 3 })).toMatch(/уже/);
    expect(rodStoreRefusal(rod({ quality: "best", stored: [entry("P1")] }), { powerUuid: "P2", epr: 3 })).toBe("");
    expect(rodStoreRefusal(rod({ stored: [entry()] }), { epr: 1 })).toMatch(/полон/);
  });
  it("заключение снимает взвод; разряд/спуск убирает запись", () => {
    const s = rodStoreState(rod(), entry());
    expect(s).toEqual({ armed: false, stored: [entry()] });
    const full = rod({ quality: "best", armed: false, stored: [entry("P1"), entry("P2")] });
    expect(rodRemoveState(full, 0).stored.map(e => e.powerUuid)).toEqual(["P2"]);
    expect(rodState({}).stored).toEqual([]);
  });
  it("разряжает только зарядивший", () => {
    expect(rodCanDischarge(entry(), { uuid: "Actor.a" })).toBe(true);
    expect(rodCanDischarge(entry(), { uuid: "Actor.b" })).toBe(false);
  });
  it("разряд — манифестация без теста с записанными Успехами и эPR", () => {
    const o = rodDischargeOpts({ ...entry(), profileIdx: 1 });
    expect(o.enunciation).toEqual({ deg: 2, epr: 4, label: "Психосиловой Жезл", rod: true });
    expect(o).toMatchObject({ mPR: 4, freeAction: true, profileIdx: 1, variantIdx: -1 });
  });
});
