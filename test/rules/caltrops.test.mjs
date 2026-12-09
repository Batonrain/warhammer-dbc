// Чеснок (core стр. 261) — rules/caltrops.mjs, свойство Ландшафта, кнопка в паке.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { hardArmourOnLegs, caltropsHobbled, hobbledTerrainMod, caltropsTooFar } from "../../module/rules/caltrops.mjs";

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
const armor = (props, legs = 4, extra = {}) => ({ type: "armor", system: { equipped: true, properties: props, leftLeg: legs, rightLeg: legs, ...extra } });

describe("Чеснок: правила", () => {
  it("жёсткая броня на обеих ногах игнорирует", () => {
    expect(hardArmourOnLegs({ items: [armor(["hard"])] })).toBe(true);
    expect(hardArmourOnLegs({ items: [armor([])] })).toBe(false);
    expect(hardArmourOnLegs({ items: [armor(["hard"], 0)] })).toBe(false);
    expect(hardArmourOnLegs({ items: [armor(["hard"], 4, { equipped: false })] })).toBe(false);
    expect(hardArmourOnLegs({ items: [armor(["hard"], 4, { rightLeg: 0 })] })).toBe(false);
  });
  it("хромота держится в своём бою, вне боя — до лечения", () => {
    const a = c => ({ flags: { "warhammer-dbc": { caltropsHobbled: { combatId: c } } } });
    expect(caltropsHobbled(a("c1"), "c1")).toBe(true);
    expect(caltropsHobbled(a("c1"), "c2")).toBe(false);
    expect(caltropsHobbled(a("c1"), null)).toBe(false);
    expect(caltropsHobbled(a(""), null)).toBe(true);
    expect(caltropsHobbled(a(""), "c9")).toBe(true);
    expect(caltropsHobbled({}, "c1")).toBe(false);
  });
  it("весь ландшафт −40, но не мягче худшей зоны", () => {
    expect(hobbledTerrainMod(0)).toBe(-40);
    expect(hobbledTerrainMod(10)).toBe(-40);
    expect(hobbledTerrainMod(-50)).toBe(-50);
  });
  it("не дальше S.b м", () => {
    expect(caltropsTooFar(4, 4)).toBe(false);
    expect(caltropsTooFar(4.1, 4)).toBe(true);
  });
});

describe("Чеснок: данные", () => {
  it("свойство Ландшафта −30 и кнопка предмета", async () => {
    const src = fs.readFileSync("module/regions/difficult-terrain.mjs", "utf8");
    expect(src).toMatch(/key: "caltrops",\s+label: "Чеснок",\s+mod: -30/);
    const j = walk("packs-src/tools").map(f => JSON.parse(fs.readFileSync(f, "utf8"))).find(x => x.name?.startsWith("Caltrops /"));
    const codes = j.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).map(e => e.code);
    expect(codes).toContain("return await useCaltrops(item);");
  });
});
