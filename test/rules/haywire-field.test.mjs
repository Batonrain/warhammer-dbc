// test/rules/haywire-field.test.mjs
//
// crb пачка А п.7 (core стр. 168): поле ЭМИ остаётся на карте, мощность 1d10
// затухает на 2 за Раунд; вошедший в поле позже получает его текущую мощность.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { haywireFieldPowerAfter, haywireFieldAlive, haywireFieldNewcomers } from "../../module/rules/haywire-field.mjs";

describe("поле ЭМИ: затухание и новички", () => {
  it("−2 за Раунд, не ниже 0", () => {
    expect(haywireFieldPowerAfter(9, 0)).toBe(9);
    expect(haywireFieldPowerAfter(9, 2)).toBe(5);
    expect(haywireFieldPowerAfter(3, 2)).toBe(0);
    expect(haywireFieldAlive(1)).toBe(true);
    expect(haywireFieldAlive(0)).toBe(false);
  });
  it("эффект — тем, кому ещё не применяли, по разу", () => {
    expect(haywireFieldNewcomers(["a", "b", "b", "c"], ["a"])).toEqual(["b", "c"]);
    expect(haywireFieldNewcomers([], ["a"])).toEqual([]);
  });
});

describe("поле ЭМИ: подключение", () => {
  it("тип поведения объявлен в system.json и зарегистрирован", () => {
    const sys = JSON.parse(fs.readFileSync("system.json", "utf8"));
    expect(sys.documentTypes.RegionBehavior).toHaveProperty("haywireZone");
    expect(fs.readFileSync("warhammer-dbc.mjs", "utf8")).toMatch(/CONFIG\.RegionBehavior\.dataModels\[HAYWIRE_ZONE_TYPE\]/);
  });
  it("кнопка «Оставить поле ЭМИ» есть на карточке ЭМИ и обрабатывается", () => {
    expect(fs.readFileSync("module/hooks.mjs", "utf8")).toMatch(/wh-haywire-field-btn/);
  });
});
