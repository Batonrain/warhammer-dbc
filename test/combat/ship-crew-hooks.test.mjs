// Хуки экипажа и щитов корабля (combat/ship-crew.mjs) и расход зарядов в Залпе — находки приёмки PR #611.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { registerShipCrewHooks } from "../../module/combat/ship-crew.mjs";
import { WarhammerShipSheet } from "../../module/sheets/ship-sheet.mjs";

const hooks = {};
const realOn = globalThis.Hooks.on;
beforeEach(() => {
  resetCaptured();
  for (const k of Object.keys(hooks)) delete hooks[k];
  globalThis.Hooks.on = (name, fn) => { (hooks[name] ??= []).push(fn); };
  registerShipCrewHooks();
  globalThis.Hooks.on = realOn;
});
afterEach(() => { globalThis.Hooks.on = realOn; });

const ship = system => ({ type: "ship", system });
const preUpdate = (actor, system) => { const changes = { system }; for (const fn of hooks.preUpdateActor) fn(actor, changes, {}); return changes.system; };

describe("корабль, собранный до учёта Прочности", () => {
  const old = () => ship({ hullIntegrity: { value: 60, max: 0 }, derived: { hullIntegrityMax: 70 } });
  it("первая же правка Прочности записывает максимум — на нуле он станет полуразрушенным", () => {
    expect(preUpdate(old(), { hullIntegrity: { value: 0 } })).toEqual({ hullIntegrity: { value: 0, max: 70 } });
  });
  it("форма листа с той же Прочностью ничего не дописывает", () => {
    expect(preUpdate(old(), { hullIntegrity: { value: 60 } })).toEqual({ hullIntegrity: { value: 60 } });
  });
});

describe("щиты подняли вручную", () => {
  it("снятая галочка возвращает полный VS", () => {
    const down = ship({ voidShieldsDown: true, shieldsSpent: 1, shieldsHalf: true });
    expect(preUpdate(down, { voidShieldsDown: false })).toEqual({ voidShieldsDown: false, shieldsHalf: false, shieldsSpent: 0 });
  });
  it("поднятые щиты форма листа не чинит: погашенные попадания остаются", () => {
    const up = ship({ voidShieldsDown: false, shieldsSpent: 1 });
    expect(preUpdate(up, { voidShieldsDown: false })).toEqual({ voidShieldsDown: false });
  });
});

describe("Залп макробатарей и крюйт-камера", () => {
  const gun = (id, spent) => ({ id, name: id, type: "component",
    system: { kind: "weapon", shipProps: [], weapon: { wType: "macrobattery", strength: 4, damage: "1d10", crit: 0, spent } } });
  const salvo = async (guns, derived = {}) => {
    const items = [...guns]; items.get = id => items.find(i => i.id === id) ?? null;
    const updates = [];
    const actor = { name: "Корабль", items, system: { derived }, updateEmbeddedDocuments: async (_t, u) => updates.push(...u) };
    captured.dice = Array(60).fill(1);
    const sheet = Object.assign(Object.create(WarhammerShipSheet.prototype), { actor });
    await sheet._resolveSalvo(guns.map(g => g.id), { bs: 60, aim: 0, range: 0, mod: 0, shields: 0, armour: 0, tgt: null });
    return updates;
  };
  it("каждая батарея тратит S зарядов, пустая не стреляет", async () => {
    expect(await salvo([gun("a", 0), gun("b", 58), gun("c", 60)])).toEqual([
      { _id: "a", "system.weapon.spent": 4 }, { _id: "b", "system.weapon.spent": 60 }]);
  });
  it("полуразрушенный корабль: S вдвое меньше", async () => {
    expect(await salvo([gun("a", 0)], { crippled: true })).toEqual([{ _id: "a", "system.weapon.spent": 2 }]);
  });
});
