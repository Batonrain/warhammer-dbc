// Ресурсы тел по Книге Пустоты v4, гл. XV (V6-6).
import { describe, it, expect } from "vitest";
import { resourceCounts, rollMineral, rollAdditional, generateBodyResources, hiddenDeposits, colonyIncome, depletion,
  resourceLine } from "../../module/rules/resource-gen.mjs";

const dice = (...seq) => () => seq.shift();

describe("ресурсы тел", () => {
  it("Наличие по телу", () => {
    expect(resourceCounts("planet", "small", dice(1, 5))).toEqual({ minerals: 0, additional: 2 });
    expect(resourceCounts("planet", "vast", dice(7, 1))).toEqual({ minerals: 7, additional: 0 });
    expect(resourceCounts("gasGiant", "", dice(1))).toMatchObject({ promethium: 1 });
    expect(resourceCounts("derelict", "", dice(4))).toMatchObject({ relics: 6 });
  });
  it("минералы, экзотика, дополнительные; органика только у живого мира", () => {
    expect([rollMineral(dice(2)), rollMineral(dice(6)), rollMineral(dice(10, 8))]).toEqual(["ore", "gems", "phlogiston"]);
    expect(rollAdditional(dice(7, 1), { canLife: false })).toBe("archeotech");
    expect(rollAdditional(dice(7), { canLife: true })).toBe("organics");
  });
  it("Малая масса — минералы не выше Ограниченного; плотная кора +10", () => {
    // Малая масса: 1d5 −2 = 1 минерал, 0 доп.; металлы, бросок 90 → потолок 40; скрытых нет (1 −2)
    const low = generateBodyResources({ type: "planet", size: "lowDensity" }, dice(3, 1, 2, 90, 1));
    expect(low.list).toEqual([{ key: "ore", abundance: 40 }]);
    const dense = generateBodyResources({ type: "planet", size: "smallDense", abundanceMod: 10 }, dice(3, 1, 2, 50, 1));
    expect(dense.list[0].abundance).toBe(60);
    expect(resourceLine(dense.list[0])).toBe("Промышленные металлы — Обширное (60)");
  });
  it("станции — Склады или Руины 2d10 +30; Руины империи +1d10 +5", () => {
    const st = generateBodyResources({ type: "station", ruinedEmpire: true }, dice(2, 3, 5, 5, 4, 8));
    expect(st.list).toEqual([{ key: "archeotech", abundance: 49 }]);
  });
  it("скрытые залежи, доход колонии, истощение", () => {
    expect(hiddenDeposits("planet", "vast", dice(6, 2, 50))).toEqual([{ key: "ore", abundance: 60 }]);
    expect(hiddenDeposits("asteroidBelt", "", dice(10))).toEqual([]);
    expect(colonyIncome("Миллионы", dice(6))).toEqual({ large: true, cargo: 6, requisition: 10 });
    expect(colonyIncome("Племя")).toEqual({ large: false, cargo: 1, requisition: 0 });
    expect([depletion("cargo", dice(3)), depletion("large", dice(1, 1, 1)), depletion("small", dice(5, 9), { gentle: true })]).toEqual([3, 8, 0]);
  });
});
