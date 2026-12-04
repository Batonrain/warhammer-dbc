// test/rules/base-passage.test.mjs — «сквозь Базы врагов нельзя» (стр. 30, core-12-m п.11.4).
import { describe, it, expect } from "vitest";
import { segmentEntersRect, pathCrossesBase } from "../../module/rules/base-passage.mjs";

const base = { x: 100, y: 100, w: 100, h: 100, name: "Враг" };
describe("путь и База врага", () => {
  it("насквозь — нельзя; мимо и до края (контакт) — можно", () => {
    expect(segmentEntersRect({ x: 50, y: 150 }, { x: 250, y: 150 }, base)).toBe(true);
    expect(segmentEntersRect({ x: 50, y: 50 }, { x: 250, y: 50 }, base)).toBe(false);
    expect(segmentEntersRect({ x: 50, y: 150 }, { x: 100, y: 150 }, base)).toBe(false);
    expect(segmentEntersRect({ x: 50, y: 100 }, { x: 250, y: 100 }, base)).toBe(false);   // вдоль края
  });
  it("ломаный путь: второй отрезок заходит внутрь", () => {
    expect(pathCrossesBase([{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 150, y: 300 }], [base])?.name).toBe("Враг");
    expect(pathCrossesBase([{ x: 0, y: 0 }, { x: 300, y: 0 }], [base])).toBeNull();
  });
});

import { rectNearPath } from "../../module/rules/base-passage.mjs";
describe("цель «на пути» (Гусар/Сабля, 591-r0)", () => {
  const path = [{ x: 0, y: 50 }, { x: 400, y: 50 }];
  it("База в пределах досягаемости от пути — на пути", () => {
    expect(rectNearPath(path, { x: 150, y: 100, w: 100, h: 100 }, 60)).toBe(true);   // край в 50 px
    expect(rectNearPath(path, { x: 150, y: 0, w: 100, h: 100 }, 0)).toBe(true);      // путь сквозь
  });
  it("далеко от пути — не на пути", () => {
    expect(rectNearPath(path, { x: 150, y: 200, w: 100, h: 100 }, 60)).toBe(false);  // край в 150 px
    expect(rectNearPath(path, { x: 600, y: 0, w: 100, h: 100 }, 60)).toBe(false);    // за концом пути
  });
  it("пути нет (одна точка) — false", () => {
    expect(rectNearPath([{ x: 0, y: 0 }], { x: 0, y: 0, w: 10, h: 10 }, 60)).toBe(false);
  });
});
