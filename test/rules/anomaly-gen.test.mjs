// Аномалии и события системы по Книге Пустоты v4, гл. XV (V6-8).
import { describe, it, expect } from "vitest";
import { anomalyCount, rollAnomaly, rollSystemEvents, rollReturnEvents, destructionOutcome } from "../../module/rules/anomaly-gen.mjs";

const dice = (...seq) => () => seq.shift();

describe("аномалии", () => {
  it("число: по 1d10, +1 за Звёздную аномалию; немного и много", () => {
    expect([2, 3, 6, 7, 9, 10].map(r => anomalyCount({}, dice(r)))).toEqual([0, 1, 1, 2, 2, 3]);
    expect(anomalyCount({ features: ["warpTurbulence"] }, dice(1))).toBe(1);
    expect(anomalyCount({ mode: "few" }, dice(6))).toBe(2);
    expect(anomalyCount({ mode: "many" }, dice(5))).toBe(7);
    expect(anomalyCount({ mode: "none" }, dice())).toBe(0);
  });
  it("одна аномалия: зона, категория, признаки, слух, суть, склад археотеха", () => {
    // зона 4 → биосфера; 50 → Археотех; признак 1; без второго; слух 1; суть 3; склад 90+20 → 100
    const a = rollAnomaly(dice(4, 50, 1, 6, 1, 3, 90));
    expect(a).toMatchObject({ zone: "primaryBiosphere", category: "archeotech", label: "Археотех", rumour: "корабли пропадают здесь без следа", archeotech: 100 });
    expect(a.signs).toHaveLength(1);
    expect(a.nature).toMatch(/^Это фабрикатор-верфь/);
    // зона 10 → пределы; 95 → Демоническая; два признака
    const b = rollAnomaly(dice(10, 95, 1, 7, 2, 1, 1));
    expect(b).toMatchObject({ zone: "outerReaches", category: "daemonic", archeotech: 0 });
    expect(b.signs).toHaveLength(2);
  });
});

describe("события системы", () => {
  it("Таблица Событий и «два события» с перебросом 10", () => {
    expect(rollSystemEvents(dice(4))).toEqual(["anomaly"]);
    expect(rollSystemEvents(dice(7))).toEqual(["colonize"]);
    expect(rollSystemEvents(dice(9))).toEqual(["destroy"]);
    expect(rollSystemEvents(dice(10, 10, 1, 8))).toEqual(["anomaly", "destroy"]);
  });
  it("возвращение: событие только на 8+", () => {
    expect(rollReturnEvents(dice(7))).toEqual([]);
    expect(rollReturnEvents(dice(8, 5))).toEqual(["colonize"]);
  });
  it("уничтожение: мелкое — без ресурса, крупное — руины 2d10 +25", () => {
    expect(destructionOutcome("Колония", dice())).toEqual({ large: false, abundance: 0 });
    expect(destructionOutcome("миллионы", dice(3, 4))).toEqual({ large: true, abundance: 32 });
  });
});
