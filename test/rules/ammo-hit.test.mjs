// Боеприпасы с эффектом на цель (core стр. 171) — rules/ammo-hit.mjs.
import { describe, it, expect } from "vitest";
import {
  ammoHitKind, roundsMark, markActive, derevenantAffects, blockWoundRecovery, bleederBleeds, staggererMod,
  isBiological, isAsphyxAmmoName, asphyxPiercesImmunity, asphyxRules
} from "../../module/rules/ammo-hit.mjs";
import { manifestPrCeiling } from "../../module/rules/psyker-talents.mjs";

describe("Боеприпасы: метки и сроки", () => {
  it("ключ эффекта", () => {
    expect(ammoHitKind({ flags: { "warhammer-dbc": { ammoHit: "quake" } } })).toBe("quake");
    expect(ammoHitKind(null)).toBe("");
  });
  it("метка на N Раундов своего боя / вне боя", () => {
    const m = roundsMark(2, { combatId: "c", round: 3 });
    expect(markActive(m, { combatId: "c", round: 5 })).toBe(true);
    expect(markActive(m, { combatId: "c", round: 6 })).toBe(false);
    expect(markActive(roundsMark(1, { worldTime: 10 }), { worldTime: 16 })).toBe(true);
    expect(markActive(roundsMark(1, { worldTime: 10 }), { worldTime: 17 })).toBe(false);
  });
});

describe("Деревенант", () => {
  it("цель не-loyalist или ксенос", () => {
    expect(derevenantAffects({ system: { alignment: "heretic", race: "human" } })).toBe(true);
    expect(derevenantAffects({ system: { alignment: "loyalist", race: "human" } })).toBe(false);
    expect(derevenantAffects({ system: { alignment: "loyalist" } })).toBe(true);
    expect(derevenantAffects({ system: { alignment: "loyalist", race: "yigori" } })).toBe(false);
    expect(derevenantAffects({ system: { alignment: "loyalist", race: "drukhari" } })).toBe(true);
    expect(derevenantAffects({ system: { alignment: "loyalist", race: "azuriane" } })).toBe(true);
  });
  it("лечение отклоняется, урон проходит", () => {
    const sys = { wounds: { value: 5, critical: 2 } };
    expect(blockWoundRecovery(sys, { wounds: 8 })).toEqual({ wounds: 5 });
    expect(blockWoundRecovery(sys, { critical: 0 })).toEqual({ critical: 2 });
    expect(blockWoundRecovery(sys, { wounds: 3, critical: 4 })).toBe(null);
  });
});

describe("Кровопускатель, Шататель", () => {
  it("Кровотечение — 1d10 не выше урона", () => {
    expect(bleederBleeds(4, 4)).toBe(true);
    expect(bleederBleeds(5, 4)).toBe(false);
    expect(bleederBleeds(1, 0)).toBe(false);
  });
  it("биологическая цель", () => {
    expect(isBiological({ type: "character" }, false)).toBe(true);
    expect(isBiological({ type: "character" }, true)).toBe(false);
    expect(isBiological({ type: "vehicle" }, false)).toBe(false);
  });
  it("S+20+15×Размер", () => {
    expect(staggererMod(1)).toBe(35);
    expect(staggererMod(3)).toBe(65);
  });
});

describe("Гроза Ведьм: mPR −1", () => {
  const psy = flags => ({ system: { psyker: { rating: 4, currentRating: 4 } }, items: [], flags: { "warhammer-dbc": flags } });
  it("потолок ниже на 1, пока метка", () => {
    const mark = roundsMark(3, { combatId: "c", round: 1 });
    expect(manifestPrCeiling(psy({ witchbanePr: mark }), {}, { combatId: "c", round: 2 }).max).toBe(3);
    expect(manifestPrCeiling(psy({ witchbanePr: mark }), {}, { combatId: "c", round: 9 }).max).toBe(4);
    expect(manifestPrCeiling(psy({}), {}, { combatId: "c", round: 2 }).max).toBe(4);
  });
});

describe("Асфикс", () => {
  it("имя боеприпаса", () => {
    expect(isAsphyxAmmoName("Asphyx / Асфикс")).toBe(true);
    expect(isAsphyxAmmoName("Hypergrowth / Гиперрост")).toBe(false);
  });
  it("пробивает только иммунитет Daemonic / Stuff of Nightmares", () => {
    expect(asphyxPiercesImmunity(["Daemonic (2) / Демонический (2)"])).toBe(true);
    expect(asphyxPiercesImmunity(["Stuff of Nightmares / Существо из Кошмаров"])).toBe(true);
    expect(asphyxPiercesImmunity(["Daemonic", "Machine / Машина"])).toBe(false);
    expect(asphyxPiercesImmunity([])).toBe(false);
  });
  it("−30 к манифестации и тестам W/Int, пока метка", () => {
    const a = { flags: { "warhammer-dbc": { asphyxMark: roundsMark(1, { combatId: "c", round: 1 }) } } };
    const r = asphyxRules(a, { combatId: "c", round: 2 });
    expect(r[0].effects[0]).toMatchObject({ value: -30, target: ["power", "basedon:wp", "basedon:int"] });
    expect(asphyxRules(a, { combatId: "c", round: 3 })).toEqual([]);
  });
});

// Облучённое и Нестабильное — данные пака (логика — combat/attack.mjs).
import fs from "node:fs";
import path from "node:path";
describe("Облучённое, Нестабильное: метки пака", () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
  const byName = n => walk("packs-src/ammunition").map(f => JSON.parse(fs.readFileSync(f, "utf8"))).find(j => j.name?.startsWith(n));
  it("флаги стоят", () => {
    expect(byName("Irradiated /").flags["warhammer-dbc"].shooterRad).toBe("1d10");
    expect(byName("Unstable /").flags["warhammer-dbc"].unstableMaximal).toBe(true);
    expect(byName("Quake /").flags["warhammer-dbc"].ammoHit).toBe("quake");
    expect(byName("Ionized /").flags["warhammer-dbc"].ionized).toBe(true);
    expect(byName("Superfluid /").flags["warhammer-dbc"].superfluid).toBe(true);
    expect(byName("Korvidari /").flags["warhammer-dbc"].korvidari).toBe(true);
    expect(byName("Waxblock /").flags["warhammer-dbc"].waxblock).toBe(true);
    expect(byName("Promethium Veil /").flags["warhammer-dbc"].promethiumVeil).toBe(true);
    expect(byName("Promethium Veil /").system.properties.some(p => p.key === "smoke")).toBe(false);
  });
  it("attack.mjs читает метки", () => {
    const src = fs.readFileSync("module/combat/attack.mjs", "utf8");
    expect(src).toContain("shooterRad");
    expect(src).toContain("unstableMaximal");
    expect(src).toContain("ionizedCombat");
    expect(src).toContain("superfluidMult");
  });
});

import { ionizedByBand, highToLowCut } from "../../module/rules/ammo-hit.mjs";
describe("Ионизированное по полосе дальности", () => {
  it("Упор: +1 кубик и Blinding", () => {
    expect(ionizedByBand("pointBlank")).toEqual({ addDice: 1, dropDice: 0, blinding: true, swapHighLow: false });
    expect(ionizedByBand("short", { pointBlank: true }).addDice).toBe(1);
  });
  it("Боевая: наибольший = наименьшему", () => {
    expect(ionizedByBand("combat").swapHighLow).toBe(true);
    expect(highToLowCut([9, 3])).toBe(6);
    expect(highToLowCut([7])).toBe(0);
    expect(highToLowCut([4, 10, 2])).toBe(8);
  });
  it("Дальняя и Экстремальная: −1 кубик; Короткая — ничего", () => {
    expect(ionizedByBand("long").dropDice).toBe(1);
    expect(ionizedByBand("extreme").dropDice).toBe(1);
    expect(ionizedByBand("short")).toEqual({ addDice: 0, dropDice: 0, blinding: false, swapHighLow: false });
  });
});
