// test/rules/noosphere.test.mjs
//
// core-7 п.4: техночудеса требуют подключения к Ноосфере (книга стр. 369);
// подключение даёт Импланты Механикум / Ноосферное Подключение / Латы Скитарии.

import { describe, it, expect, afterEach } from "vitest";
import { isNoosphereConnector, hasNoosphereConnector, needsNoosphereConnect } from "../../module/rules/noosphere.mjs";
import { migrateNoosphereConnect } from "../../module/migrations/noosphere-connect.mjs";

const trait = name => ({ name, type: "trait" });
const MECH = trait("Mechanicum Implants / Импланты Механикум");
const UPLINK = { name: "Noospheric Uplink / Ноосферное Подключение", type: "implant" };
const PLATE = { name: "Skitarii War Plate / Боевые Латы Скитарии", type: "armor" };

describe("чем подключаются к Ноосфере", () => {
  it("Импланты Механикум, Ноосферное Подключение, Латы Скитарии", () => {
    expect([MECH, UPLINK, PLATE].every(isNoosphereConnector)).toBe(true);
  });
  it("одноимённое не того типа и чужие предметы — нет", () => {
    expect(isNoosphereConnector({ ...UPLINK, type: "talent" })).toBe(false);
    expect(isNoosphereConnector(trait("Machine / Машина"))).toBe(false);
    expect(hasNoosphereConnector([])).toBe(false);
  });
  it("тумблер нужно включить, только если он выключен и есть чем подключаться", () => {
    expect(needsNoosphereConnect({ system: { noosphereConnected: false }, items: [MECH] })).toBe(true);
    expect(needsNoosphereConnect({ system: { noosphereConnected: true }, items: [MECH] })).toBe(false);
    expect(needsNoosphereConnect({ system: { noosphereConnected: false }, items: [] })).toBe(false);
  });
});

describe("миграция: тумблер у уже играющих", () => {
  afterEach(() => { delete globalThis.game; delete globalThis.ui; });
  const actorOf = (id, items, connected = false) => {
    const a = { id, name: id, items, system: { noosphereConnected: connected }, updates: [] };
    a.update = async d => { a.updates.push(d); a.system.noosphereConnected = d["system.noosphereConnected"]; };
    return a;
  };
  it("включает техножрецам, не трогает остальных, повтор — ничего", async () => {
    const priest = actorOf("p", [MECH]), skitarius = actorOf("s", [PLATE]), guard = actorOf("g", []), on = actorOf("o", [UPLINK], true);
    globalThis.game = { user: { isGM: true }, actors: [priest, skitarius, guard, on], scenes: [] };
    globalThis.ui = { notifications: { info() {}, warn() {} } };
    expect(await migrateNoosphereConnect()).toEqual({ fixed: 2, failed: 0 });
    expect([priest, skitarius, guard, on].map(a => a.system.noosphereConnected)).toEqual([true, true, false, true]);
    expect(await migrateNoosphereConnect()).toEqual({ fixed: 0, failed: 0 });
  });
});
