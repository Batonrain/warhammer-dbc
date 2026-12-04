// test/regions/wall-barrier-overlay.test.mjs
//
// Вид особых стен (макет «Сквозь стены» v2, вариант Б): какие стены рисовать
// ГМу и игроку и как режется пунктир. Сама отрисовка канвас-зависима и здесь
// не тестируется (прецедент — test/regions/aura-rings.test.mjs).

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { barrierWallsToDraw, barrierFlagOf, dashSegments, BARRIER_STYLES } from "../../module/regions/wall-barrier-overlay.mjs";
import { SACRED_WALL_FLAG, WARP_WALL_FLAG, wallPassInfo } from "../../module/rules/wall-pass.mjs";

const plain  = { id: "p", c: [0, 0, 100, 0], flags: {} };
const warp   = { id: "w", c: [0, 0, 0, 100], flags: { [WARP_WALL_FLAG]: true } };
const sacred = { id: "s", c: [0, 0, 100, 100], flags: { [SACRED_WALL_FLAG]: true } };
const walls  = [plain, warp, sacred];
const flagsOf = list => list.map(w => w.flag).sort();

describe("barrierWallsToDraw", () => {
  it("ГМ в слое Стен видит Золотую и освящённую, обычные — нет", () => {
    expect(flagsOf(barrierWallsToDraw({ gmLayer: true, walls }))).toEqual([SACRED_WALL_FLAG, WARP_WALL_FLAG].sort());
  });
  it("игрок без «Сквозь стены» ничего не видит", () => {
    expect(barrierWallsToDraw({ gmLayer: false, blockedBy: [], walls })).toEqual([]);
  });
  it("Бестелесный (демон) видит только Золотую, псайкер с Ключом — только освящённую, Псалом — ничего", () => {
    // blockedBy — из wallPassInfo Кода: Бестелесность → warpBarrier, Ключ → sacredBarrier, Псалом → null
    expect(flagsOf(barrierWallsToDraw({ blockedBy: [WARP_WALL_FLAG], walls }))).toEqual([WARP_WALL_FLAG]);
    expect(flagsOf(barrierWallsToDraw({ blockedBy: [SACRED_WALL_FLAG], walls }))).toEqual([SACRED_WALL_FLAG]);
    expect(barrierWallsToDraw({ blockedBy: [null], walls })).toEqual([]);
    expect(wallPassInfo(null)).toBeNull();
  });
  it("стена с обеими пометками рисуется один раз, золотом", () => {
    const both = { c: [0, 0, 1, 1], flags: { [WARP_WALL_FLAG]: true, [SACRED_WALL_FLAG]: true } };
    expect(barrierWallsToDraw({ gmLayer: true, walls: [both] })).toEqual([{ c: both.c, flag: WARP_WALL_FLAG }]);
    expect(barrierFlagOf(both.flags)).toBe(WARP_WALL_FLAG);
  });
});

describe("вид линий", () => {
  it("Золотая — сплошная со свечением, освящённая — пунктир", () => {
    expect(BARRIER_STYLES[WARP_WALL_FLAG]).toMatchObject({ color: 0xf2c94c, glow: true, dash: null });
    expect(BARRIER_STYLES[SACRED_WALL_FLAG]).toMatchObject({ color: 0xfff6d0, glow: false });
    expect(BARRIER_STYLES[SACRED_WALL_FLAG].dash).toBeTruthy();
  });
  it("пунктир режет стену 100 px на штрихи 14/10 и не выходит за конец", () => {
    const segs = dashSegments([0, 0, 100, 0], [14, 10]);
    expect(segs.length).toBe(5);
    expect(segs[0]).toEqual([0, 0, 14, 0]);
    expect(segs.at(-1)[2]).toBeLessThanOrEqual(100);
  });
});
