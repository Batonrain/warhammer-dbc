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
    expect(cultureCharGrantPatch(sys, cultureFxOf(astartes({ legion: "XIV" })).charGrant).patch).toEqual({
      "system.characteristics.t.grantedImp": "average", "system.characteristics.t.improvement": "average" });
  });
  it("куплено больше — не понижается", () => {
    const sys = { characteristics: { t: { improvement: "trained", grantedImp: "average" } } };
    expect(cultureCharGrantPatch(sys, { t: "average" }).patch).toEqual({});
  });
  it("смена Культуры возвращает прежний уровень (ревью core-11, В4)", () => {
    const sys = { characteristics: { t: { improvement: "average", grantedImp: "average" } } };
    const prev = { t: { imp: "average", prevImp: "simple", prevGranted: "none" } };
    const r = cultureCharGrantPatch(sys, null, prev);
    expect(r.patch).toEqual({ "system.characteristics.t.grantedImp": "none", "system.characteristics.t.improvement": "simple" });
    expect(r.keys).toEqual(["t"]);
    expect(r.record).toEqual({});
  });
});

describe("Саламандры", () => {
  it("Бископея +10 S и T, −10 A; Каталептический Узел −2 Инициативы", () => {
    expect(getLegion("XVIII").effects).toEqual({
      charValueBonuses: [{ stat: "s", value: 10 }, { stat: "t", value: 10 }, { stat: "ag", value: -10 }], initMod: -2 });
  });
});

// ── перебросы Культуры раз за сцену (п.4.2) ─────────────────────────────────
import { resolveTest } from "../../module/rules/resolve-test.mjs";
import { legionCultureRerollSource, spendLegionCultureReroll } from "../../module/rules/legion-culture-reroll.mjs";
import { LEGION_CULTURE_LIMIT } from "../../module/rules/legion-culture-keys.mjs";

function marine(geneSeed) {
  const flags = {};
  const a = { ...astartes(geneSeed), name: "Брат", uuid: "Actor.m", type: "character", flags,
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
  a.items = Object.assign([], { contents: [] });
  return a;
}
const rerollIds = (actor, ctx) => resolveTest({ actor, ...ctx }).rerolls.map(r => r.ruleId);

describe("перебросы Культуры", () => {
  it("Ультрамарины: Command — переброс Культуры, Dodge — нет", () => {
    const a = marine({ legion: "XIII" });
    expect(rerollIds(a, { kind: "skill", skill: "command", char: "fel" })).toContain("legion.culture.ultramarines");
    expect(rerollIds(a, { kind: "skill", skill: "dodge", char: "ag" })).not.toContain("legion.culture.ultramarines");
  });
  it("Тысяча Сынов: Lore — группа навыков", () => {
    expect(rerollIds(marine({ legion: "XV" }), { kind: "skill", group: "forbiddenLore", char: "int" }))
      .toContain("legion.culture.thousandSons");
  });
  it("Тёмные Ангелы: против Астартес — да, против человека — нет", () => {
    const a = marine({ legion: "I" });
    const astartesFoe = { system: { race: "astartes" }, items: [] };
    const human = { system: { race: "human" }, items: [] };
    expect(rerollIds(a, { kind: "skill", skill: "dodge", char: "ag", targetActor: astartesFoe })).toContain("legion.culture.vsAstartes");
    expect(rerollIds(a, { kind: "skill", skill: "dodge", char: "ag", targetActor: human })).not.toContain("legion.culture.vsAstartes");
  });
  it("Ангелы Искупления (своя Культура без переброса) — нет", () => {
    const a = marine({ legion: "I", chapter: "absolution" });
    const foe = { system: { race: "astartes" }, items: [] };
    expect(rerollIds(a, { kind: "skill", skill: "dodge", char: "ag", targetActor: foe })).not.toContain("legion.culture.vsAstartes");
  });
  it("Красные Когти: любой тест на T", () => {
    expect(rerollIds(marine({ legion: "X", chapter: "redtalons" }), { kind: "skill", skill: "athletics", char: "t" }))
      .toContain("legion.culture.redTalons");
  });
  it("переброс несёт ограничитель, после траты до конца сцены недоступен", async () => {
    const a = marine({ legion: "XIII" });
    const r = resolveTest({ actor: a, kind: "skill", skill: "logic", char: "int" }).rerolls.find(x => x.ruleId === "legion.culture.ultramarines");
    expect(r.limit).toBe(LEGION_CULTURE_LIMIT);
    expect(legionCultureRerollSource(a)).toBeTruthy();
    await spendLegionCultureReroll(a);
    expect(legionCultureRerollSource(a)).toBe(null);
  });
});
