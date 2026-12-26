// Создание планет по Книге Пустоты v4, гл. XV (V6-5).
import { describe, it, expect } from "vitest";
import { rollBody, rollGravity, rollOrbitalFeatures, rollAtmosphere, rollClimate, rollHabitability, rollContinents,
  generatePlanet } from "../../module/rules/planet-gen.mjs";

const dice = (...seq) => () => seq.shift();

describe("тело, гравитация, орбита", () => {
  it("тело и поправка гравитации; титан и Коричневый карлик", () => {
    expect(rollBody(false, dice(1))).toMatchObject({ size: "lowDensity", grav: -7 });
    expect(rollBody(true, dice(9, 8), { zone: "outerReaches" })).toMatchObject({ size: "gargantuan", titanic: true, moonsCloser: true });
    expect(rollGravity(true, rollBody(true, dice(10)), dice()).key).toBe("titanic");
    // Малая масса: 9 −7 = 2 → Низкая
    expect(rollGravity(false, { grav: -7 }, dice(9)).key).toBe("low");
  });
  it("орбитальные особенности: число по гравитации (минимум 1), луны отдельно", () => {
    const low = rollGravity(false, { grav: 0 }, dice(1));
    // 1d5 −3 = −1 → 1 бросок; 95 −10 = 85 → Малая луна
    expect(rollOrbitalFeatures(false, low, dice(2, 95))).toEqual({ features: ["Малая луна"], moons: 0 });
    const norm = rollGravity(false, { grav: 0 }, dice(5));
    expect(rollOrbitalFeatures(false, norm, dice(4, 95, 10)).moons).toBe(1);
  });
});

describe("атмосфера, климат, обитаемость", () => {
  it("гигант — Плотная, Состав из Вида; каменистая — Наличие с гравитацией", () => {
    expect(rollAtmosphere(true, {}, dice(9))).toMatchObject({ presence: "heavy", type: "deadly", kind: "Сернокислотная" });
    expect(rollAtmosphere(false, { atmo: -2 }, dice(3))).toEqual({ presence: "none" });
    expect(rollAtmosphere(false, { atmo: 0 }, dice(6, 8), { haven: true })).toEqual({ presence: "moderate", type: "pure" });
  });
  it("климат: без атмосферы по зоне, иначе 1d10 ±6, Углекислая теплее", () => {
    expect(rollClimate("innerCauldron", { presence: "none" }, dice())).toBe("burning");
    expect([rollClimate("outerReaches", { presence: "thin" }, dice(5)), rollClimate("primaryBiosphere", { presence: "thin", kind: "Углекислая" }, dice(5))])
      .toEqual(["ice", "hot"]);
  });
  it("обитаемость: только Заражённая и Чистая; штрафы климата; Пылающий не выше 3", () => {
    expect(rollHabitability({ type: "toxic" }, "temperate", dice(10))).toBe("inhospitable");
    expect(rollHabitability({ type: "pure" }, "hot", dice(10))).toBe("verdant");
    expect(rollHabitability({ type: "pure" }, "ice", dice(10), { haven: true })).toBe("trappedWater");
    expect([rollContinents("verdant", dice(4)), rollContinents("inhospitable", dice(4))]).toEqual([true, false]);
  });
  it("луна не крупнее своей каменистой планеты и без орбитальных особенностей", () => {
    const moon = generatePlanet({ zone: "primaryBiosphere", parent: { isGiant: false, size: "small" } }, dice(10, 2, 5, 1, 1));
    expect(moon.body.size).toBe("small");
    expect(moon.orbit).toEqual({ features: [], moons: 0 });
  });
});
