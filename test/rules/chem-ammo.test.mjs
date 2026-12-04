// Фторированное (core стр. 206) и Химпак (core стр. 204) — rules/chem-ammo.mjs.
import { describe, it, expect } from "vitest";
import {
  chempackHalfSpent, chempackJamExplodes, loadedAmmoOf, isFluorinated, isChempack, FLUOR_CLOUD, CHEMPACK_BLAST
} from "../../module/rules/chem-ammo.mjs";

const NS = "warhammer-dbc";
const ammo = (id, flag) => ({ id, flags: { [NS]: { [flag]: true } } });
const weaponWith = (a, cur, max) => {
  const items = [a];
  items.get = id => items.find(i => i.id === id);
  return { parent: { items }, system: { loadedAmmoId: a.id, magazineCur: cur, magazineMax: max } };
};

describe("Химпак", () => {
  it("разряжен на 50% — в магазине не больше половины", () => {
    expect(chempackHalfSpent(15, 30)).toBe(true);
    expect(chempackHalfSpent(16, 30)).toBe(false);
    expect(chempackHalfSpent(0, 0)).toBe(false);
  });
  it("Клин взрывает только полуразряженный заряженный Химпак", () => {
    expect(chempackJamExplodes(weaponWith(ammo("c", "chempack"), 10, 30))).toBe(true);
    expect(chempackJamExplodes(weaponWith(ammo("c", "chempack"), 20, 30))).toBe(false);
    expect(chempackJamExplodes(weaponWith(ammo("x", "fluorinated"), 10, 30))).toBe(false);
  });
  it("профиль книги", () => {
    expect(CHEMPACK_BLAST).toMatchObject({ damage: "2d10+3", damageType: "energy", penetration: 2, blast: 3, toxic: 0 });
  });
});

describe("Фторированное", () => {
  it("метка и облако Blast 2, Smoke 2, Toxic 3", () => {
    const w = weaponWith(ammo("f", "fluorinated"), 5, 10);
    expect(isFluorinated(loadedAmmoOf(w))).toBe(true);
    expect(isChempack(loadedAmmoOf(w))).toBe(false);
    expect(FLUOR_CLOUD).toEqual({ blast: 2, smoke: 2, toxic: 3 });
    expect(loadedAmmoOf({ system: {} })).toBeNull();
  });
});
