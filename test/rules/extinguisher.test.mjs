// Огнетушитель / Тушитель (core стр. 261) — rules/extinguisher.mjs и данные пака.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { extinguisherOutcome, isStandardFlame, formulaMinusOneDie, isExtinguisherWeapon } from "../../module/rules/extinguisher.mjs";
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
const byName = (dir, start) => walk(dir).map(f => JSON.parse(fs.readFileSync(f, "utf8"))).find(j => j.name?.startsWith(start));

describe("Огнетушитель: исход струи", () => {
  it("стандартное пламя 1d10 гаснет без броска", () => {
    expect(isStandardFlame("1d10")).toBe(true);
    expect(isStandardFlame("")).toBe(true);
    expect(extinguisherOutcome("1d10", 10)).toBe("out");
    expect(extinguisherOutcome(" 1D10 ", 99)).toBe("out");
  });
  it("сильнее: бросок ≤10 — гаснет, >10 — теряет кубик", () => {
    expect(extinguisherOutcome("2d10", 10)).toBe("out");
    expect(extinguisherOutcome("2d10", 11)).toBe("weaken");
    expect(extinguisherOutcome("1d10+2", 12)).toBe("weaken");
  });
  it("кубик меньше", () => {
    expect(formulaMinusOneDie("2d10")).toBe("1d10");
    expect(formulaMinusOneDie("3d10+2")).toBe("2d10+2");
    expect(formulaMinusOneDie("1d10+2")).toBe("2");
    expect(formulaMinusOneDie("2+1d10")).toBe("2");
    expect(formulaMinusOneDie("1d10")).toBe("0");
    expect(formulaMinusOneDie("5")).toBe("5");
  });
});

describe("Огнетушитель: данные пака и релей", () => {
  const weapon = byName("packs-src/weapons", "Fire Extinguisher /");
  const charge = byName("packs-src/tools", "Extinguisher /");
  it("струя помечена, Тушитель — кнопка", () => {
    expect(isExtinguisherWeapon(weapon)).toBe(true);
    expect(charge.flags["warhammer-dbc"].extinguisherCharge).toBe(true);
    const codes = charge.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).map(e => e.code);
    expect(codes).toContain("return await useExtinguisherCharge(item);");
  });
  it("ГМ пишет тушение только от носителя огнетушителя", () => {
    const withExt = { items: [{ flags: { "warhammer-dbc": { extinguisher: true } } }] };
    const ctx = initiator => ({ initiatorOwned: true, initiator });
    expect(checkTargetWrite({ kind: "extinguish", mode: "out" }, ctx(withExt)).ok).toBe(true);
    expect(checkTargetWrite({ kind: "extinguish", mode: "weaken" }, ctx(withExt)).ok).toBe(true);
    expect(checkTargetWrite({ kind: "extinguish", mode: "out" }, ctx({ items: [] })).ok).toBe(false);
    expect(checkTargetWrite({ kind: "extinguish", mode: "burn" }, ctx(withExt)).ok).toBe(false);
    const item = { flags: { "warhammer-dbc": { extinguisherCharge: true } } };
    const withCharge = { items: Object.assign([item], { get: id => (id === "abc" ? item : undefined) }) };
    expect(checkTargetWrite({ kind: "extinguish", mode: "out", chargeItemId: "abc" }, ctx(withCharge)).ok).toBe(true);
    expect(checkTargetWrite({ kind: "extinguish", mode: "weaken", chargeItemId: "abc" }, ctx(withCharge)).ok).toBe(false);
    expect(checkTargetWrite({ kind: "extinguish", mode: "out", chargeItemId: "zzz" }, ctx(withCharge)).ok).toBe(false);
  });
});
