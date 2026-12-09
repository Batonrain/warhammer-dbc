// test/rules/weapon-mod-reload.test.mjs — магазин и перезарядка от модов (справка «Моды оружия» И-3, core стр. 171, 207).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { modReloadAp, magazineAfterReload, rapidReloadAllowed } from "../../module/rules/weapon-mod-reload.mjs";
import { effectiveClipMax, getModEffects } from "../../module/combat/weapon-mods.mjs";
import { reloadApCost } from "../../module/combat/reload.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

describe("перезарядка с модами", () => {
  it("Rld ×2 не дольше 10 Полных действий", () => {
    const fx = { reloadMult: 2, reloadCap: 10 };
    expect(modReloadAp(reloadApCost("½"), fx)).toBe(2);     // ½ → 1 Полное
    expect(modReloadAp(reloadApCost("2"), fx)).toBe(8);     // 2 → 4 Полных
    expect(modReloadAp(reloadApCost("6"), fx)).toBe(20);    // 6 → 12, потолок 10
    expect(modReloadAp(0, fx)).toBe(0);                      // бесплатная остаётся бесплатной
  });
  it("Дуплюс: переворот вдвое (окр.▼)", () => {
    expect(modReloadAp(reloadApCost("1"), {}, { duplusFlip: true })).toBe(1);
    expect(modReloadAp(reloadApCost("½"), {}, { duplusFlip: true })).toBe(0);
    expect(modReloadAp(reloadApCost("1"), {}, { duplusFlip: false })).toBe(2);
  });
  it("Ракетный Барабан: по одной ракете; Rapid Reload раз в Раунд", () => {
    expect(magazineAfterReload(1, 3, { reloadOneRound: true })).toBe(2);
    expect(magazineAfterReload(3, 3, { reloadOneRound: true })).toBe(3);
    expect(magazineAfterReload(0, 30, {})).toBe(30);
    expect(rapidReloadAllowed({ rapidReloadOncePerRound: true }, "c:1", "c:1")).toBe(false);
    expect(rapidReloadAllowed({ rapidReloadOncePerRound: true }, "c:1", "c:2")).toBe(true);
    expect(rapidReloadAllowed({ rapidReloadOncePerRound: true }, undefined, "")).toBe(true);
    expect(rapidReloadAllowed({}, "c:1", "c:1")).toBe(true);
  });
  it("«Clip задать» сильнее множителей", () => {
    expect(effectiveClipMax(1, { clipSet: 3, clipMult: 2 })).toBe(3);
    expect(effectiveClipMax(30, { clipMult: 2, clipMod: 0 })).toBe(60);
  });
  it("агрегат: мод с «Clip задать» и Rld ×2 до 10", () => {
    const mod = { id: "m", type: "weaponMod", name: "Мод", system: { installedOn: "w1", requiresWorn: [],
      effects: { reloadMult: 2, reloadCap: 10, clipSet: 1 } } };
    const actor = { id: "a", items: Object.assign([mod], { filter: f => [mod].filter(f) }) };
    expect(getModEffects(actor, { id: "w1", system: {} })).toMatchObject({ reloadMult: 2, reloadCap: 10, clipSet: 1 });
  });
  it("пак: Ракетный Барабан, Дуплюс; Древкопушка/Ствол-рукоятка — встроенный ствол (вариант Б), не поля мода", () => {
    const fx = n => allPackDocuments("weapon-mods").find(d => d.doc.name.startsWith(n))?.doc.system.effects;
    expect(fx("Shaftgun")).toMatchObject({ integratesWeapon: "polearm", reloadMult: 1, addProps: [] });
    expect(fx("Handlegun")).toMatchObject({ integratesWeapon: "blade", clipSet: 0, addProps: [] });
    expect(fx("Rocket Drum")).toMatchObject({ clipSet: 3, reloadOneRound: true, rapidReloadOncePerRound: true });
    expect(fx("Duplus").reloadHalfAlternate).toBe(true);
  });
});
