// test/combat/footprint-sample.test.mjs — клетки токена для «помещений» (2-2).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { footprintSamplePoints } from "../../module/combat/templates.mjs";

describe("footprintSamplePoints", () => {
  it("2×2: центры четырёх клеток и утопленные углы", () => {
    const pts = footprintSamplePoints({ x: 0, y: 0, width: 2, height: 2 }, 100);
    expect(pts).toContainEqual({ x: 50, y: 150 });
    expect(pts).toContainEqual({ x: 150, y: 150 });
    expect(pts).toContainEqual({ x: 198, y: 2 });
    // Комната x ∈ [200, 400): токен вплотную снаружи — ни одной точки внутри.
    expect(pts.some(p => p.x >= 200)).toBe(false);
    // Комната x ∈ [100, 300): правый столбец клеток внутри.
    expect(pts.some(p => p.x >= 100 && p.x < 300)).toBe(true);
  });
  it("½ клетки — центр не выходит за край", () => {
    expect(footprintSamplePoints({ x: 0, y: 0, width: 0.5, height: 0.5 }, 100)[0]).toEqual({ x: 25, y: 25 });
  });
});
