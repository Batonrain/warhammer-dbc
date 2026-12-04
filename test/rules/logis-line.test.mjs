// test/rules/logis-line.test.mjs — строка «ЛД на выделенной цели» вкладки ТЕХ (макет UI 01.12).
import { describe, it, expect } from "vitest";
import { logisTargetLine, logisTotal, logisKey } from "../../module/rules/logis-data.mjs";

const map = { [logisKey("Actor.a")]: { uuid: "Actor.a", name: "Орк", n: 2 }, [logisKey("Actor.b")]: { uuid: "Actor.b", n: 0 } };

describe("строка ЛД", () => {
  it("цель с ЛД — имя, число, потолок и точки", () => {
    expect(logisTargetLine(map, { uuid: "Actor.a", name: "Орк" }, 3)).toEqual({ name: "Орк", n: 2, cap: 3, pips: [{ on: true }, { on: true }, { on: false }] });
  });
  it("цель без ЛД — 0; нет цели или сам жрец — null", () => {
    expect(logisTargetLine(map, { uuid: "Actor.c", name: "Гретчин" }, 2)).toMatchObject({ n: 0, pips: [{ on: false }, { on: false }] });
    expect(logisTargetLine(map, null, 2)).toBeNull();
    expect(logisTargetLine(map, { uuid: "Actor.me" }, 2, "Actor.me")).toBeNull();
  });
  it("всего объектов с ЛД", () => {
    expect(logisTotal(map)).toBe(1);
    expect(logisTotal({})).toBe(0);
  });
});
