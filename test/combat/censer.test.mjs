// test/combat/censer.test.mjs — Кадило (мод, core стр. 222): какие гранаты годятся и что делает попадание газом.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { isGasGrenade, censerHitParts, censerModOn } from "../../module/combat/censer.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const grenade = en => allPackDocuments("weapons").find(({ doc }) => doc.name.split("/")[0].trim() === en)?.doc;

describe("Кадило", () => {
  it("заправка — гранаты с газом или дымом, не Фраг", () => {
    expect(isGasGrenade(grenade("Smoke").system)).toBe(true);
    expect(isGasGrenade(grenade("Hallucinogenic").system)).toBe(true);
    expect(isGasGrenade(grenade("Blight").system)).toBe(true);
    expect(isGasGrenade(grenade("Frag").system)).toBe(false);
  });
  it("Дымовая — облако 7 м без урона; Моровая — урон и Toxic, без Blast", () => {
    expect(censerHitParts(grenade("Smoke").system)).toMatchObject({ smoke: 7, damage: "" });
    const blight = censerHitParts(grenade("Blight").system);
    expect(blight.damage).toBe("2d10");
    expect(blight.effectProps.map(p => p.key)).toEqual(["linger", "toxic"]);
  });
  it("мод Кадила на оружии находится по installedOn", () => {
    const owner = { items: [] };
    const w = { id: "m1", parent: owner };
    owner.items.push(w, { type: "weaponMod", system: { installedOn: "m1", effects: { censer: true } } });
    expect(censerModOn(w)).toBeTruthy();
    expect(censerModOn({ id: "x", parent: owner })).toBe(null);
  });
});
