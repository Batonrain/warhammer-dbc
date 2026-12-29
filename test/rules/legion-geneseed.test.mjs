// test/rules/legion-geneseed.test.mjs — мутации геносемени Легионов (мелкий остаток 29.11).
import { describe, it, expect } from "vitest";
import { geneseedWoundsMods, geneseedBionicSurgery } from "../../module/rules/legion-geneseed.mjs";
import { LEGION_CULTURE_RULES } from "../../module/rules/library/legion-cultures.mjs";
import { PREDICATES } from "../../module/rules/predicates.mjs";

const marine = legion => ({ system: { race: "astartes", geneSeed: { legion } } });
describe("геносемя Легионов", () => {
  it("Бископея Имперских Кулаков: +5 Ран; другим — нет", () => {
    expect(geneseedWoundsMods(marine("VII"))).toEqual([{ label: "Бископея (Имперские Кулаки)", value: 5 }]);
    expect(geneseedWoundsMods(marine("IV"))).toEqual([]);
  });
  it("Оолитическая Почка Железных Воинов: +20 к операции бионики, адаптация /4", () => {
    expect(geneseedBionicSurgery(marine("IV"))).toMatchObject({ mod: 20, recoveryDiv: 4 });
    expect(geneseedBionicSurgery(marine("VII"))).toBeNull();
    // Серебряные Черепа — то же химерическое геносемя (ревью).
    expect(geneseedBionicSurgery({ system: { geneSeed: { legion: "XIII", chapter: "silverskulls" } } })).toMatchObject({ mod: 20, recoveryDiv: 4 });
    expect(geneseedBionicSurgery({ system: { geneSeed: { legion: "XIII", chapter: "" } } })).toBeNull();
  });
  it("Ухо Лимана Детей Императора: +20 только на слух", () => {
    const r = LEGION_CULTURE_RULES.find(x => x.id === "legion.geneseed.lymansEar");
    expect(r.effects[0]).toMatchObject({ target: "all", value: 20, auto: true });
    expect(PREDICATES.geneSeedLegion(marine("III"), {}, r.when.geneSeedLegion)).toBe(true);
    expect(PREDICATES.testSense({}, { sense: "hearing" }, r.when.testSense)).toBe(true);
    expect(PREDICATES.testSense({}, { sense: "sight" }, r.when.testSense)).toBe(false);
  });
});

// Каталептический Узел Уничтожителей: −20 к тесту Ментальной Травмы.
import { resolveTest } from "../../module/rules/resolve-test.mjs";
describe("Каталептический Узел Уничтожителей", () => {
  const destroyer = { type: "character", items: [], effects: [], system: { race: "astartes",
    geneSeed: { legion: "V", chapter: "destroyers", cultureLegion: "", cultureChapter: "" }, characteristics: { wp: { total: 40 } }, conditions: {}, fatigue: { value: 0 } },
    getFlag: () => undefined };
  it("тест Ментальной Травмы −20, обычный тест W — без поправки; другой орден — нет", () => {
    const sum = ctx => resolveTest({ actor: destroyer, ...ctx }).autoMods.filter(m => /legion\.geneseed\.destroyers/.test(m.ruleId)).reduce((s, m) => s + m.value, 0);
    expect(sum({ kind: "skill", char: "wp", mentalTrauma: true })).toBe(-20);
    expect(sum({ kind: "skill", char: "wp" })).toBe(0);
    expect(PREDICATES.geneSeedChapter({ system: { geneSeed: { legion: "V", chapter: "" } } }, {}, ["V/destroyers"])).toBe(false);
  });
});

describe("строки Хирургеона (М3В)", () => {
  it("Серебряный Череп — +20 и ×4; Консорциум — Преимущество; прочие — пусто", async () => {
    const { surgeonOrderPerks } = await import("../../module/rules/legion-geneseed.mjs");
    const silver = { system: { race: "astartes", geneSeed: { legion: "XIII", chapter: "silverskulls" } }, items: [] };
    expect(surgeonOrderPerks(silver).map(p => p.value)).toEqual(["+20", "×4 быстрее"]);
    expect(surgeonOrderPerks({ system: { race: "astartes", geneSeed: { legion: "III", chapter: "consortium" } }, items: [] }, "III/consortium"))
      .toEqual([{ label: "Консорциум: работа с Геносеменем", value: "Преимущество" }]);
    expect(surgeonOrderPerks({ system: { race: "human" }, items: [] })).toEqual([]);
  });
});
