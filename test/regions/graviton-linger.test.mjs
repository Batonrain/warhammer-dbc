// test/regions/graviton-linger.test.mjs — Гравитонное Ружьё (стр. 171): у оружия и
// Linger (5), и Graviton. Зона «Остаётся» получает оба поведения Гравитонного:
// усыхание радиуса на Ход стрелка и Трудный Ландшафт−30 (стр. 168).
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { gravitonBehaviors, GRAVITON_ZONE_TYPE } from "../../module/regions/graviton-zone.mjs";
import { DIFFICULT_TERRAIN_TYPE } from "../../module/regions/difficult-terrain.mjs";

describe("Гравитонное поверх зоны «Остаётся»", () => {
  it("два поведения: усыхание со стрелком и радиусом, Ландшафт −30", () => {
    const b = gravitonBehaviors("Actor.x", 5);
    expect(b.map(x => x.type)).toEqual([GRAVITON_ZONE_TYPE, DIFFICULT_TERRAIN_TYPE]);
    expect(b[0].system).toEqual({ attackerUuid: "Actor.x", radiusMeters: 5 });
    expect(b[1].system.extraMod).toBe(-30);
  });
});
