// test/rules/infrasong.test.mjs — Обряды Ужаса и Трепета (пачка Ж).
import { describe, it, expect } from "vitest";
import { infrasongRules, infrasongOf, infrasongImmune } from "../../module/rules/infrasong.mjs";

const dread = { key: "Rite of Dread", ib: 4, singer: "Жрец", distance: 30, range: 90 };
describe("Инфрапеснь", () => {
  it("Ужас: −3×I.b на Мораль, сам; вне дальности — ничего", () => {
    const [r] = infrasongRules({ items: [] }, [dread]);
    expect(r.effects[0]).toMatchObject({ kind: "rollBonus", target: "morale", value: -12, auto: true });
    expect(infrasongRules({ items: [] }, [{ ...dread, distance: 91 }])).toEqual([]);
  });
  it("Трепет — галочка встречного теста", () => {
    const [r] = infrasongRules({ items: [] }, [{ ...dread, key: "Rite of Awe" }]);
    expect(r.effects[0]).toMatchObject({ target: "opposed", value: -12 });
    expect(r.effects[0].auto).toBeUndefined();
  });
  it("Импланты Механикум — иммунитет; песнь узнаётся по Техночуду", () => {
    expect(infrasongImmune({ items: [{ name: "Mechanicum Implants / Импланты Механикум" }] })).toBe(true);
    expect(infrasongRules({ items: [{ name: "Mechanicum Implants" }] }, [dread])).toEqual([]);
    expect(infrasongOf({ type: "techPower", name: "Rite of Dread / Обряд Ужаса" })?.target).toBe("morale");
    expect(infrasongOf({ type: "talent", name: "Rite of Dread" })).toBe(null);
  });
});
