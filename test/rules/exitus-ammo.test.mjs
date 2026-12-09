// test/rules/exitus-ammo.test.mjs
//
// Пачка А (crb, core стр. 188): спецпатроны Экзитуса. Щитобой — «игнорирует все
// силовые щиты-куполы и сквозные (но не дефлекторы)… Если щит способен
// перегружаться, бросать на него всё равно нужно, считая его рейтинг перегрузки
// вдвое выше». Адский Огонь Экзитуса — C, Extreme (8), Toxic (3), провал Toxic —
// 3d10. Патроны подходят обоим стволам Экзитуса (метка оружия списком).

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { shieldbreakerOverloads, ammoFitsWeapon } from "../../module/rules/ammo-override.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

describe("Щитобой: перегрузка вдвое", () => {
  it("бросок ≤ 2×порога — перегрузка; щит без перегрузки — нет", () => {
    expect(shieldbreakerOverloads(20, 10)).toBe(true);
    expect(shieldbreakerOverloads(21, 10)).toBe(false);
    expect(shieldbreakerOverloads(1, 0)).toBe(false);
  });
  it("damage.mjs: купола и сквозные не защищают, бросок перегрузки идёт", () => {
    const src = fs.readFileSync("module/combat/damage.mjs", "utf8");
    expect(src).toMatch(/shieldbreaker/);
    expect(src).toMatch(/ignoreDomeShields: ignoreDomeShields \|\| shieldbreaker/);
  });
});

describe("патроны Экзитуса в паке", () => {
  const ammo = () => packDocuments("ammunition", "ammo").map(x => x.doc);
  const weapon = name => packDocuments("weapons", "weapon").map(x => x.doc).find(d => d.name.startsWith(name));
  const asItem = d => ({ ...d, type: d.type });
  it("Щитобой и Адский Огонь подходят винтовке и пистолету Экзитус, но не болтеру", () => {
    const sb = ammo().find(d => d.name.startsWith("Shieldbreaker"));
    const hf = ammo().find(d => d.name.startsWith("Hellfire (Exitus)"));
    expect(sb?.system?.shieldbreaker).toBe(true);
    expect(hf?.system?.properties).toEqual(expect.arrayContaining([{ key: "extreme", rating: 8 }, { key: "toxic", rating: 3, rating2: "3d10" }]));
    expect(hf.system.ignoreNaturalArmourBio).toBe(true);
    for (const w of ["Exitus Rifle", "Exitus Pistol"]) {
      expect(ammoFitsWeapon(asItem(sb), asItem(weapon(w))), w).toBe(true);
      expect(ammoFitsWeapon(asItem(hf), asItem(weapon(w))), w).toBe(true);
    }
    expect(ammoFitsWeapon(asItem(sb), asItem(weapon("Bolter")))).toBe(false);
  });
});
