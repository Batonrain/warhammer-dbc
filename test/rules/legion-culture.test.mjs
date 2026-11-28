// test/rules/legion-culture.test.mjs
//
// Культура Легиона как источник правил (core-11 п.4, «Черты Легионов»
// стр. 489–506): чья Культура у персонажа, условие `culture`, скидка −500 XP
// на Элитный архетип, Гвозди Мясника и «Т до +10», Саламандры −2 Инициативы.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { cultureKeyOf, cultureFxOf, cultureEliteDiscount } from "../../module/rules/legion-culture.mjs";
import { cultureCharGrantPatch } from "../../module/rules/legion-culture-grants.mjs";
import { PREDICATES } from "../../module/rules/predicates.mjs";
import { getLegion, resolveCultureFx } from "../../module/constants/legions.mjs";
import { eliteCostFor } from "../../module/apps/elite-buy.mjs";
import { eliteAvailability } from "../../module/sheets/elite-picker.mjs";

const astartes = geneSeed => ({ system: { race: "astartes", geneSeed: { legion: "", chapter: "", cultureLegion: "", cultureChapter: "", ...geneSeed } }, items: [] });

describe("чья Культура", () => {
  it("как у геносемени — легион", () => {
    expect(cultureKeyOf(astartes({ legion: "XII" }))).toBe("XII");
  });
  it("орден со своей Культурой — свой ключ", () => {
    expect(cultureKeyOf(astartes({ legion: "I", chapter: "vengeance" }))).toBe("I/vengeance");
  });
  it("перенятая чужая Культура важнее своей", () => {
    expect(cultureKeyOf(astartes({ legion: "VIII", cultureLegion: "XVI" }))).toBe("XVI");
  });
  it("не Астартес — пусто", () => {
    expect(cultureKeyOf({ system: {} })).toBe("");
  });
  it("условие правил culture", () => {
    expect(PREDICATES.culture(astartes({ legion: "XII" }), {}, ["XII"])).toBe(true);
    expect(PREDICATES.culture(astartes({ legion: "I", chapter: "absolution" }), {}, ["I"])).toBe(false);
    expect(PREDICATES.culture({ system: {} }, {}, ["XII"])).toBe(false);
  });
});

describe("Пожиратели Миров", () => {
  it("Frenzy, Fire in Blood и Hatred (любые 3) — Талантами Культуры", () => {
    expect(resolveCultureFx("XII", "").grantTalents).toEqual(["Frenzy", "Fire in Blood", "Hatred (любые 3)"]);
  });
  it("Гвозди Мясника — Чертой Культуры", () => {
    expect(cultureFxOf(astartes({ legion: "XII" })).grantTraits).toEqual(["Butcher's Nails"]);
  });
  it("Берсерк Кхорна дешевле на 500 XP", () => {
    const doc = { name: "Khorne Berzerker / Берсерк Кхорна", system: { cost: 2000 } };
    const a = astartes({ legion: "XII" });
    expect(eliteCostFor(a, doc).cost).toBe(1500);
    expect(eliteCostFor(astartes({ legion: "I" }), doc).cost).toBe(2000);
  });
});

describe("Гвардия Смерти", () => {
  const plague = { name: "Plague Marine / Чумной Десантник", system: { cost: 2500, race: "Космодесантник",
    requirements: { primary: [{ kind: "corruption", min: 99 }], secondary: [] } } };
  it("Чумной Десантник −500 XP", () => {
    expect(eliteCostFor(astartes({ legion: "XIV" }), plague).cost).toBe(2000);
  });
  it("и доступен без требований", () => {
    expect(cultureEliteDiscount(astartes({ legion: "XIV" }), plague).bypassReq).toBe(true);
    expect(eliteAvailability(astartes({ legion: "XIV" }), plague).available).toBe(true);
  });
  it("продвижение Т до +10 — бесплатное улучшение «average»", () => {
    const sys = { characteristics: { t: { improvement: "simple", grantedImp: "none" } } };
    expect(cultureCharGrantPatch(sys, cultureFxOf(astartes({ legion: "XIV" })).charGrant)).toEqual({
      "system.characteristics.t.grantedImp": "average", "system.characteristics.t.improvement": "average" });
  });
  it("куплено больше — не понижается", () => {
    const sys = { characteristics: { t: { improvement: "trained", grantedImp: "average" } } };
    expect(cultureCharGrantPatch(sys, { t: "average" })).toEqual({});
  });
});

describe("Саламандры", () => {
  it("Бископея +10 S и T, −10 A; Каталептический Узел −2 Инициативы", () => {
    expect(getLegion("XVIII").effects).toEqual({
      charValueBonuses: [{ stat: "s", value: 10 }, { stat: "t", value: 10 }, { stat: "ag", value: -10 }], initMod: -2 });
  });
});
