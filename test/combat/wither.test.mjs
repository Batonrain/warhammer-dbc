// test/combat/wither.test.mjs
// Увядание (малая психосила Тауматургии): «растения в ауре PR×2 м гибнут» —
// у зон Трудного Ландшафта в радиусе снимается «Густой подлесок» (пачка Б2, 05.12).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { isWitherPower, witherRadiusM, thicketBehaviorsInCircle } from "../../module/combat/wither.mjs";

/** Квадратная зона [x0..x1]×[y0..y1] с одним поведением Трудного Ландшафта. */
const zone = (x0, x1, system, disabled = false) => ({
  testPoint: ({ x, y }) => x >= x0 && x <= x1 && y >= -50 && y <= 50,
  behaviors: [{ type: "difficultTerrain", disabled, system }]
});

describe("Увядание", () => {
  it("опознаётся по имени, Проклятье Праха — другая сила", () => {
    expect(isWitherPower({ name: "Wither / Увядание" })).toBe(true);
    expect(isWitherPower({ name: "Wither Hex / Проклятье Праха" })).toBe(false);
  });
  it("радиус ауры — PR×2 м", () => {
    expect(witherRadiusM(3)).toBe(6);
    expect(witherRadiusM(0)).toBe(0);
  });
  it("задевает только подлесок в круге: зона краем в ауре — да, дальше — нет; другие свойства не трогает", () => {
    const near = zone(250, 400, { thicket: true });          // край в 250 px, круг радиусом 300 px
    const far = zone(500, 600, { thicket: true });
    const mud = zone(-100, 100, { mud: true, thicket: false });
    const off = zone(-100, 100, { thicket: true }, true);     // выключенное поведение
    const scene = { regions: [near, far, mud, off] };
    const hit = thicketBehaviorsInCircle(scene, { x: 0, y: 0 }, 300);
    expect(hit).toEqual([near.behaviors[0]]);
  });
});
