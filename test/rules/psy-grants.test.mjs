// core-6 6a: выдачи психосилы (Черты/Таланты) следуют за её активностью и эPR каста.
import { describe, it, expect } from "vitest";
import { psyMechanicsChange, psyGrantsToRegrant } from "../../module/rules/psy-grants.mjs";

describe("psyMechanicsChange — какая правка психосилы требует пересинхронизации", () => {
  it("поддержание, эPR каста и срок — да; прочие поля — нет", () => {
    expect(psyMechanicsChange({ system: { isSustained: true } })).toEqual({ sync: true, epr: false });
    expect(psyMechanicsChange({ system: { sustainedEpr: 5 } })).toEqual({ sync: true, epr: true });
    expect(psyMechanicsChange({ flags: { "warhammer-dbc": { psyTimed: { unit: "worldTime" } } } }).sync).toBe(true);
    expect(psyMechanicsChange({ flags: { "warhammer-dbc": { "-=psyTimed": null } } }).sync).toBe(true);
    expect(psyMechanicsChange({ system: { notes: "x" } }).sync).toBe(false);
    expect(psyMechanicsChange({ flags: { "warhammer-dbc": { sustainMeditation: true } } }).sync).toBe(false);
    expect(psyMechanicsChange(undefined).sync).toBe(false);
  });
});

describe("psyGrantsToRegrant — рейтинг выданной Черты от эPR каста", () => {
  const entries = [{ id: "e1", kind: "trait", rating: "pr" }, { id: "e2", kind: "talent", rating: "" }];
  const granted = [
    { id: "t1", system: { rating: 3 }, flags: { "warhammer-dbc": { abilityEntryId: "e1" } } },
    { id: "t2", system: {}, flags: { "warhammer-dbc": { abilityEntryId: "e2" } } }
  ];
  it("эPR вырос — Черта выдаётся заново; совпадает — не трогается", () => {
    expect(psyGrantsToRegrant(entries, granted, { pr: 6 })).toEqual(["t1"]);
    expect(psyGrantsToRegrant(entries, granted, { pr: 3 })).toEqual([]);
  });
  it("Таланты и Черты без формулы рейтинга не трогаются", () => {
    expect(psyGrantsToRegrant([{ id: "e1", kind: "trait", rating: "" }], granted, { pr: 9 })).toEqual([]);
  });
});

import { mechItemRollData, mechFormulaTotalSafe } from "../../module/rules/mech-formula.mjs";
describe("формула «deg» — Успехи каста психосилы", () => {
  it("у психосилы — sustainedDegree, у актора и прочих предметов — 0", () => {
    const actor = { system: { characteristics: {}, psyker: { rating: 3 } } };
    const rd = mechItemRollData(actor, { type: "psychicPower", system: { sustainedEpr: 4, sustainedDegree: 3 } });
    expect(mechFormulaTotalSafe("2*deg", rd)).toBe(6);
    expect(mechItemRollData(actor, { type: "trait", system: {} }).deg).toBe(0);
  });
});
