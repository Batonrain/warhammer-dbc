// test/rules/rig-very-awkward.test.mjs — «очень неудобная» разгрузка (core-12-m п.11.3, стр. 27):
// достал/убрал оттуда — в этот Ход не перемещается.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { inVeryAwkwardRigLocation, rigNoMoveActive } from "../../module/constants/rig.mjs";
import { pathCeilingOf } from "../../module/combat/path-limit.mjs";

function owner(comfort, flags = {}) {
  const rig = { id: "rig1", type: "gear", system: { rig: { comfort, slots: [], magLocks: [] } } };
  const items = [rig]; items.get = id => items.find(i => i.id === id);
  return { items, flags: { "warhammer-dbc": { stowage: { gun: "bp:rig1" }, ...flags } },
    getFlag(ns, k) { return this.flags[ns]?.[k]; }, system: { movement: {} } };
}
describe("очень неудобная разгрузка", () => {
  it("рюкзак «очень неудобный» — да; «неудобный» — нет", () => {
    expect(inVeryAwkwardRigLocation(owner("veryAwkward"), { id: "gun" })).toBe(true);
    expect(inVeryAwkwardRigLocation(owner("awkward"), { id: "gun" })).toBe(false);
  });
  it("метка этого Хода обнуляет потолок пути; в другой Ход — нет", () => {
    const combat = { started: true, id: "c", round: 2, turn: 1 };
    const a = owner("veryAwkward", { rigNoMoveTurn: { combatId: "c", round: 2, turn: 1 } });
    expect(rigNoMoveActive(a, combat)).toBe(true);
    expect(rigNoMoveActive(a, { ...combat, turn: 2 })).toBe(false);
    const prev = globalThis.game.combat; globalThis.game.combat = combat;
    expect(pathCeilingOf(a).ceiling).toBe(0);
    globalThis.game.combat = prev;
  });
});
