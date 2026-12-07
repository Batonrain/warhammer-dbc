// Лорд Дискордант: Вор Духов, Адосвязанный, аура (21.11.2026).
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { packDocById } from "../support/pack-doc.mjs";
import { stolenSpirits, hellboundMark, hellboundLimit, noosphereAuraOn, isTechPriest, spiritThiefRange, isDaemonicMachine, friendlyMachine, DAEMON_ENGINE_IDS } from "../../module/rules/lord-discordant.mjs";
import fs from "node:fs";
import path from "node:path";

describe("Демоническое Подключение: какая машина подходит", () => {
  const with_ = (type, name) => ({ items: [{ type, name }] });
  it("Черта Daemonic (X) или Черта Техники Daemonic Possession — да; Daemonic Presence — нет", () => {
    expect(isDaemonicMachine(with_("trait", "Daemonic / Демонический (X)"))).toBe(true);
    expect(isDaemonicMachine(with_("vehicleTrait", "Daemonic Possession / Демоническая Одержимость"))).toBe(true);
    expect(isDaemonicMachine(with_("trait", "Daemonic Presence / Демоническое Присутствие"))).toBe(false);
    expect(isDaemonicMachine({ items: [] })).toBe(false);
  });
  it("демонические машины пака (Адский Сталкер и вся папка) узнаются, обычная техника — нет", () => {
    const dir = "packs-src/vehicles/Демонические_Машины";
    expect(isDaemonicMachine(packDocById(dir, "hS7tLkr2dQv9XeWm"))).toBe(true); // Hell Stalker
    expect(isDaemonicMachine(packDocById(dir, "CEPZbRLuAQVE79og"))).toBe(true); // Defiler
    expect(isDaemonicMachine(packDocById("packs-src/vehicles/Легионы", "DShyVrIWXbnetvgG"))).toBe(false); // Rhino
  });
  it("копия в мире без флага (выдана до него) узнаётся по компендиуму-источнику; список = помеченные в паке", () => {
    const stalker = { items: [], flags: {}, _stats: { compendiumSource: "Compendium.warhammer-dbc.vehicles.Actor.hS7tLkr2dQv9XeWm" } };
    expect(isDaemonicMachine(stalker)).toBe(true);
    const dir = "packs-src/vehicles/Демонические_Машины";
    const flagged = fs.readdirSync(dir).filter(f => f.endsWith(".json") && f !== "_Folder.json")
      .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
      .filter(j => j.flags?.["warhammer-dbc"]?.daemonEngine).map(j => j._id);
    expect([...DAEMON_ENGINE_IDS].sort()).toEqual(flagged.sort());
  });
  it("дружественная — та же сторона токена или своя машина; нейтральная и чужая — нет", () => {
    expect(friendlyMachine(1, 1)).toBe(true);
    expect(friendlyMachine(1, -1)).toBe(false);
    expect(friendlyMachine(1, 0)).toBe(false);
    expect(friendlyMachine(1, -1, true)).toBe(true); // Сталкер из пака — токен «враждебный», но владеет игрок Лорда
    expect(friendlyMachine(undefined, -1)).toBe(false);
  });
});

describe("Вор Духов Машины", () => {
  it("духи = max(Размер, ⌊I.b/3⌋)", () => {
    expect(stolenSpirits({ size: 4, intB: 3 })).toBe(4);
    expect(stolenSpirits({ size: 1, intB: 7 })).toBe(2);
    expect(stolenSpirits({ size: -1, intB: 2 })).toBe(0);
  });
  it("радиус эффектов — I×0,5 м", () => {
    expect(spiritThiefRange({ system: { characteristics: { int: { total: 45 } } } })).toBe(22);
  });
});

describe("Адосвязанный", () => {
  it("предел ½W.b (окр.▲), лишняя вытесняет самую старую", () => {
    expect(hellboundLimit({ system: { characteristics: { wp: { bonus: 5 } } } })).toBe(3);
    let r = hellboundMark([], { uuid: "a", name: "A" }, 2);
    r = hellboundMark(r.list, { uuid: "b", name: "B" }, 2);
    expect(r.dropped).toBe(null);
    r = hellboundMark(r.list, { uuid: "c", name: "C" }, 2);
    expect(r.dropped.uuid).toBe("a");
    expect(r.list.map(m => m.uuid)).toEqual(["b", "c"]);
    expect(hellboundMark(r.list, { uuid: "c" }, 2).dropped).toBe(null);
  });
});

describe("Порченная Ноосфера", () => {
  it("аура только верхом, техножрец — у кого есть Техночудеса", () => {
    const trait = { type: "trait", name: "Corrupted Noosphere / Порченная Ноосфера" };
    expect(noosphereAuraOn({ items: [trait], system: { mount: { uuid: "Actor.x" } } })).toBe(true);
    expect(noosphereAuraOn({ items: [trait], system: { mount: { uuid: "" } } })).toBe(false);
    expect(isTechPriest({ items: [{ type: "techPower" }] })).toBe(true);
    expect(isTechPriest({ items: [] })).toBe(false);
  });
});
