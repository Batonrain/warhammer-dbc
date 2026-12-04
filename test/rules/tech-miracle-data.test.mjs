// test/rules/tech-miracle-data.test.mjs
//
// core-7 п.1 и п.5: чтение профиля Техночуда (X формулой, рейтинги свойств
// формулами книги, подпись типа), цена Процесса «X ⚙», требование
// «Техночудо» и вердикт изучения.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { techRating, techPropRating, techPropRatings, techTypeLabel } from "../../module/rules/tech-miracle-data.mjs";
import { processCostOf } from "../../module/rules/technomystic-talents.mjs";
import { actorMeetsReq, describeReqEntry, isReqComplete } from "../../module/apps/mechanics.mjs";
import { techLearnVerdict } from "../../module/rules/tech-learn.mjs";

const chars = (intTotal = 47) => ({ int: { total: intTotal, bonus: Math.floor(intTotal / 10) } });
const actorOf = (over = {}) => ({ system: { characteristics: chars(), skills: {}, groupSkills: {}, ...over.system }, items: over.items ?? [] });
const tech = (system = {}, flags = {}) => ({ name: "Чудо", type: "techPower", system: { rating: 0, ratingFormula: "", extraTypes: [], ...system }, flags });

describe("X типа Техночуда", () => {
  it("число из rating, формула из ratingFormula по I.b", () => {
    const a = actorOf();
    expect(techRating(a, tech({ rating: 2 }))).toBe(2);
    expect(techRating(a, tech({ ratingFormula: "I.b" }))).toBe(4);
    expect(techRating(a, tech({ ratingFormula: "I.b*2" }))).toBe(8);
  });
  it("формула считается по поправленным характеристикам (Железо)", () => {
    expect(techRating(actorOf(), tech({ ratingFormula: "I.b*2" }), chars(52))).toBe(10);
  });
});

describe("рейтинги свойств атаки формулами книги", () => {
  const ctx = { actor: actorOf(), chars: chars(), x: 3 };
  it("число и пусто — как есть", () => {
    expect(techPropRating(7, ctx)).toBe(7);
    expect(techPropRating("", ctx)).toBe("");
    expect(techPropRating("9", ctx)).toBe(9);
  });
  it("«I.b», «ceil(I.b/2)», «11-X» — до числа", () => {
    expect(techPropRating("I.b", ctx)).toBe(4);
    expect(techPropRating("ceil(I.b/2)", ctx)).toBe(2);
    expect(techPropRating("11-X", ctx)).toBe(8);
  });
  it("кубики остаются формулой с подставленными числами", () => {
    expect(techPropRating("1d10+ceil(I.b/2)", ctx)).toBe("1d10+2");
    expect(techPropRating("1d10+I.b", ctx)).toBe("1d10+4");
    expect(techPropRating("Xd5", ctx)).toBe("3d5");
  });
  it("список: Дуга 7 / 1d10+I.b", () => {
    expect(techPropRatings([{ key: "arc", rating: 7, rating2: "1d10+I.b" }], ctx))
      .toEqual([{ key: "arc", rating: 7, rating2: "1d10+4" }]);
  });
});

describe("подпись типа на листе", () => {
  const a = actorOf();
  it("без моделируемого типа — «—», а не «Императив (X)»", () => {
    expect(techTypeLabel(a, tech({ miracleType: "" }))).toBe("—");
  });
  it("основной с X формулой и доп. тип", () => {
    expect(techTypeLabel(a, tech({ miracleType: "imperative", ratingFormula: "I.b*2",
      extraTypes: [{ type: "slavoslovie", x: 1 }] }))).toBe("Императив (8), Славословие (1)");
  });
  it("тип без X — просто имя", () => {
    expect(techTypeLabel(a, tech({ miracleType: "anima", extraTypes: [{ type: "doctrine", x: 0 }] }))).toBe("Анима, Доктрина");
  });
});

describe("цена Процесса «X ⚙»", () => {
  it("берётся из выбранного X, обычная — из sustainCost", () => {
    expect(processCostOf(tech({ sustained: true, sustainCostX: true, xValue: 3, sustainCost: 0 }))).toBe(3);
    expect(processCostOf(tech({ sustained: true, sustainCost: 0.5 }))).toBe(0.5);
    expect(processCostOf(tech({ sustained: false, sustainCostX: true, xValue: 3 }))).toBe(0);
  });
});

describe("требование «Техночудо» и изучение", () => {
  const reqTech = name => ({ id: "t", kind: "reqTech", sourceName: name });
  const warding = { name: "Vox Warding / Вокс Ограждение", type: "techPower" };

  it("выполнено, если на акторе есть чудо с этим именем (любая половина)", () => {
    expect(isReqComplete(reqTech("Vox Warding / Вокс Ограждение"))).toBe(true);
    expect(actorMeetsReq(actorOf({ items: [warding] }), reqTech("Vox Warding / Вокс Ограждение"))).toBe(true);
    expect(actorMeetsReq(actorOf({ items: [warding] }), reqTech("Vox Warding"))).toBe(true);
  });
  it("психосила с тем же именем не засчитывается", () => {
    expect(actorMeetsReq(actorOf({ items: [{ ...warding, type: "psychicPower" }] }), reqTech("Vox Warding"))).toBe(false);
  });
  it("описание для окна отказа", () => {
    expect(describeReqEntry(reqTech("Vox Warding"))).toBe("Техночудо: Vox Warding");
  });

  it("вердикт изучения: невыполненное требование названо, без требований — можно", () => {
    const power = tech({}, { "warhammer-dbc": { req: [{ id: "g", operator: "AND", entries: [reqTech("Vox Warding")] }] } });
    expect(techLearnVerdict(actorOf(), power)).toEqual({ ok: false, failed: ["Техночудо: Vox Warding"] });
    expect(techLearnVerdict(actorOf({ items: [warding] }), power).ok).toBe(true);
    expect(techLearnVerdict(actorOf(), tech()).ok).toBe(true);
  });
});

import { techTestIsAuto, TECH_AUTO_TEST } from "../../module/rules/tech-miracle-data.mjs";
describe("«Тест: Автоматически» у Техночуда (пачка Ж)", () => {
  it("auto — без броска; навык и пустое — с броском", () => {
    expect(techTestIsAuto({ testSkill: TECH_AUTO_TEST })).toBe(true);
    expect(techTestIsAuto({ testSkill: "techUse" })).toBe(false);
    expect(techTestIsAuto({})).toBe(false);
  });
});

import { techDurationFor } from "../../module/rules/tech-miracle-data.mjs";
describe("срок Техночуда без Процесса (пачка Ж)", () => {
  it("число и формула от I.b; у Процесса и без поля — срока нет", () => {
    expect(techDurationFor({ system: { activeDuration: "1" } })).toEqual({ amount: 1, unit: "round" });
    expect(techDurationFor({ system: { activeDuration: "int", activeUnit: "minute" } }, { int: 4 })).toEqual({ amount: 4, unit: "minute" });
    expect(techDurationFor({ system: { activeDuration: "1", process: true } })).toBe(null);
    expect(techDurationFor({ system: {} })).toBe(null);
  });
});

import { techHitsFor } from "../../module/rules/tech-miracle-data.mjs";
describe("попадания за Успех (Глаза Моравека, пачка Ж)", () => {
  it("с флагом — по Успехам, без — одно", () => {
    const eyes = { flags: { "warhammer-dbc": { hitsPerSuccess: true } } };
    expect(techHitsFor(eyes, 3)).toBe(3);
    expect(techHitsFor(eyes, 0)).toBe(1);
    expect(techHitsFor({}, 4)).toBe(1);
  });
});

import { techDurationHasDice, techDurationDiceExpr } from "../../module/rules/tech-miracle-data.mjs";
describe("срок Техночуда кубиком (UI 78348d906)", () => {
  it("кубик узнаётся, I.b/int/x подставляются, кубики остаются", () => {
    const it1 = { system: { activeDuration: "1d5+int" } };
    expect(techDurationHasDice(it1)).toBe(true);
    expect(techDurationDiceExpr(it1, { int: 4 })).toBe("1d5+4");
    expect(techDurationDiceExpr({ system: { activeDuration: "1d10+I.b" } }, { int: 3 })).toBe("1d10+3");
    expect(techDurationHasDice({ system: { activeDuration: "int" } })).toBe(false);
    expect(techDurationHasDice({ system: { activeDuration: "1d5", process: true } })).toBe(false);
    expect(techDurationDiceExpr({ system: { activeDuration: "2" } })).toBe(null);
  });
});
