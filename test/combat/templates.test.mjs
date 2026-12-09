// test/combat/templates.test.mjs
//
// Разовый Шаблон зоны поражения (wdbc-1pa/wdbc-wlwf): здесь проверяется
// только чистая геометрия (перевод метров в пиксели фигуры Region-документа).
// Само размещение (canvas.regions.placeRegion) и поиск токенов —
// canvas-обвязка, foundry-stub.mjs её не эмулирует, проверяется живьём.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { blastCircleShape, sprayConeShape, pxPerMeter } from "../../module/combat/templates.mjs";

describe("шаблон Взрывного — круг", () => {
  it("радиус в пикселях = метры × пикселей-на-метр", () => {
    expect(blastCircleShape(3, 100)).toEqual({ type: "circle", x: 0, y: 0, radius: 300 });
  });

  it("центр фигуры всегда 0;0 — canvas.regions.placeRegion сам двигает превью мышью", () => {
    const shape = blastCircleShape(5, 70);
    expect(shape.x).toBe(0);
    expect(shape.y).toBe(0);
  });
});

describe("шаблон Распыления — конус 30°", () => {
  it("длина в пикселях = метры × пикселей-на-метр, угол по умолчанию 30°", () => {
    expect(sprayConeShape(10, 100)).toEqual({ type: "cone", x: 0, y: 0, radius: 1000, angle: 30, rotation: 0 });
  });

  it("угол переопределяем явно", () => {
    expect(sprayConeShape(4, 50, 60).angle).toBe(60);
  });
});

// wdbc-8zi (п.4): фолбэк раньше отдавал голый grid.size (пикселей на КЛЕТКУ)
// вместо пикселей на МЕТР — на сетке с grid.distance≠1 (клетка = N метров)
// Взрывное/Распыление рисовались бы в N раз крупнее/мельче нужного. Верная
// формула — та же, что canvas.dimensions.distancePixels: size/distance.
describe("pxPerMeter (wdbc-8zi, п.4)", () => {
  const savedCanvas = globalThis.canvas;
  afterEach(() => { globalThis.canvas = savedCanvas; });

  it("canvas.dimensions готов — используется distancePixels напрямую", () => {
    globalThis.canvas = { dimensions: { distancePixels: 141 }, grid: { size: 100, distance: 1 } };
    expect(pxPerMeter()).toBe(141);
  });

  it("dimensions ещё не готов, клетка = 1 метр — фолбэк равен grid.size", () => {
    globalThis.canvas = { grid: { size: 100, distance: 1 } };
    expect(pxPerMeter()).toBe(100);
  });

  it("dimensions не готов, клетка = 2 метра — фолбэк делит на distance, а не отдаёт голый size", () => {
    globalThis.canvas = { grid: { size: 100, distance: 2 } };
    expect(pxPerMeter()).toBe(50);
  });

  it("canvas.grid тоже недоступен — берётся canvas.scene.grid с тем же делением", () => {
    globalThis.canvas = { scene: { grid: { size: 140, distance: 2 } } };
    expect(pxPerMeter()).toBe(70);
  });

  it("канваса нет вовсе — дефолт 100", () => {
    globalThis.canvas = undefined;
    expect(pxPerMeter()).toBe(100);
  });
});

// Возврат QA (01.12): в хуке updateToken v14 документ ещё на старом месте —
// шаблон Техночуда/Вязь должны мерить по _source (tokenPositionNow).
describe("tokensInRegion: позиция после перемещения, а не посреди анимации", () => {
  it("поля документа ещё на старом месте — считается итоговая позиция из _source", async () => {
    const { tokensInRegion } = await import("../../module/combat/templates.mjs");
    const doc = { x: 0, y: 0, width: 1, height: 1, elevation: 0, _source: { x: 0, y: 0, width: 1, height: 1 } };
    // Апдейт пришёл (итог в _source), а поля документа ещё в начале анимации.
    const move = (x, y) => { doc._source.x = x; doc._source.y = y; };
    const token = { actor: {}, document: doc, get center() { return { x: doc.x + 50, y: doc.y + 50 }; } };
    // Зона — квадрат 1000…1200 по обеим осям.
    const region = { testPoint: p => p.x >= 1000 && p.x <= 1200 && p.y >= 1000 && p.y <= 1200 };
    globalThis.canvas = { grid: { size: 100 }, tokens: { placeables: [token] } };
    try {
      expect(tokensInRegion(region)).toHaveLength(0);
      move(1050, 1050);
      expect(tokensInRegion(region)).toHaveLength(1);
      expect(tokensInRegion(region, { footprint: true })).toHaveLength(1);
      // Обратно наружу: поля документа ещё «внутри» от прошлого шага — мерим по _source.
      doc.x = 1050; doc.y = 1050;
      move(0, 0);
      expect(tokensInRegion(region)).toHaveLength(0);
    } finally { globalThis.canvas = undefined; }
  });
});

// Мелочь ревью пачки Ж: шаблон Техночуда не раздавал эффект, пока ГМ смотрит
// другую сцену — токены брались с канваса. tokenDocsInRegion мерит по документам
// сцены шаблона, канвас не нужен.
describe("tokenDocsInRegion: сцена без канваса", () => {
  it("фишки сцены шаблона — по _source, канваса нет", async () => {
    const { tokenDocsInRegion } = await import("../../module/combat/templates.mjs");
    const mk = (x, y) => ({ actor: {}, x: 0, y: 0, width: 1, height: 1, elevation: 0, _source: { x, y, width: 1, height: 1 } });
    const inside = mk(1050, 1050), outside = mk(0, 0), noActor = { ...mk(1050, 1050), actor: null };
    const scene = { grid: { size: 100 }, tokens: { contents: [inside, outside, noActor] } };
    const region = { parent: scene, testPoint: p => p.x >= 1000 && p.x <= 1200 && p.y >= 1000 && p.y <= 1200 };
    globalThis.canvas = undefined;
    expect(tokenDocsInRegion(region)).toEqual([inside]);
  });
  it("sweepTechZones не отказывается от сцены, которую ГМ не смотрит", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("module/regions/tech-zone.mjs", "utf8");
    expect(src).not.toMatch(/scene !== globalThis\.canvas\?\.scene/);
    expect(src).toMatch(/tokenDocsInRegion\(region\)/);
  });
});
