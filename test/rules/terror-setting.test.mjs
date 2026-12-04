// test/rules/terror-setting.test.mjs — «Тактика Террора» (VIII) и «Храм Ужаса»
// (Братство Ночи), Основная книга стр. 490: +2 Успеха за создание ужасающей
// обстановки; Братству — +3 к ритуалам на такой местности за каждый Успех.
import { describe, it, expect } from "vitest";
import { successAddChecked } from "../../module/rules/roll-mods.mjs";
import { terrorGroundFlag, terrorGroundRitualBonus } from "../../module/rules/terror-ground.mjs";
import { LEGION_CULTURE_RULES } from "../../module/rules/library/legion-cultures.mjs";
import { isKnownEffectKind } from "../../module/rules/effects.mjs";

const D = 86400;
const rule = id => LEGION_CULTURE_RULES.find(r => r.id === id);

describe("+2 Успеха за ужасающую обстановку", () => {
  it("правила Повелителей Ночи и Братства Ночи — галочка successAdd +2", () => {
    expect(isKnownEffectKind("successAdd")).toBe(true);
    expect(rule("legion.culture.nightLords.terrorSetting").when.culture).toEqual(["VIII"]);
    expect(rule("legion.culture.nightLords.terrorSetting").effects[0]).toMatchObject({ kind: "successAdd", value: 2 });
    expect(rule("legion.culture.brotherhoodNight.terrorSetting").effects[0]).toMatchObject({ kind: "successAdd", value: 2, markFlag: "terrorGround" });
  });
  it("надбавка — только по отмеченным галочкам; несколько складываются", () => {
    const mods = [{ ruleId: "a", successAdd: 2, markFlag: "terrorGround" }, { ruleId: "b", successAdd: 1 }, { ruleId: "c", value: 10 }];
    expect(successAddChecked(mods, [])).toEqual({ add: 0, marks: [] });
    expect(successAddChecked(mods, ["a"])).toEqual({ add: 2, marks: ["terrorGround"] });
    expect(successAddChecked(mods, ["a", "b"]).add).toBe(3);
  });
});

describe("Храм Ужаса: ритуал на ужасающей местности", () => {
  it("3 Успеха — 3 суток, +9 к ритуалу на той же Сцене", () => {
    const flag = terrorGroundFlag(3, 1000, "s1");
    expect(flag).toEqual({ deg: 3, until: 1000 + 3 * D, sceneId: "s1" });
    expect(terrorGroundRitualBonus(flag, 1000 + D, "s1")).toBe(9);
  });
  it("другая Сцена или срок вышел — бонуса нет", () => {
    const flag = terrorGroundFlag(2, 0, "s1");
    expect(terrorGroundRitualBonus(flag, D, "s2")).toBe(0);
    expect(terrorGroundRitualBonus(flag, 2 * D + 1, "s1")).toBe(0);
    expect(terrorGroundRitualBonus(null, 0, "s1")).toBe(0);
  });
});
