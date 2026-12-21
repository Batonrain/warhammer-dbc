// @isolate — заполняет кэш архетипов (archetypes.mjs) паком, а сбросить его модуль
// не умеет: в общем воркере следующие файлы видели бы пак вместо констант.
// test/apps/exodite-creation.test.mjs
//
// 19.12: Мастер создания не пускал Экзодита дальше страницы «Архетип» — список
// был пуст, а семь его Архетипов из пака попадали к Людям. Сама раса была
// заготовкой: без Характеристик, Навыков и Талантов (Книга Аэльдари: Ответвления).

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeAll } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { archetypesForRace, refreshArchetypeCache } from "../../module/apps/archetypes.mjs";

const docs = pack => allPackDocuments(pack).map(d => d.doc ?? d);
const keys = list => list.map(([k]) => k).sort();
const EXODITE = ["exoditeArtisan", "exoditeDragonPrince", "exoditeDragonWarrior", "exoditeExile",
  "exoditeHunter", "exoditeRider", "exoditeStoneSinger"];

describe("Архетипы Экзодита", () => {
  beforeAll(async () => {
    const archetypes = docs("archetypes").filter(d => d.type === "archetype");
    globalThis.game.packs = { get: id => (id.endsWith(".archetypes") ? { getDocuments: async () => archetypes } : null) };
    await refreshArchetypeCache();
  });

  it("Экзодит видит все семь, Иннари с Прошлым Экзодита — те же", () => {
    expect(keys(archetypesForRace("exodite"))).toEqual(EXODITE);
    expect(keys(archetypesForRace("ynnari", { pastRace: "exodite" }))).toEqual(EXODITE);
  });

  it("Люди и Полуэльдар Архетипов Экзодита не видят", () => {
    for (const race of ["human", "halfEldar"])
      expect(keys(archetypesForRace(race)).filter(k => k.startsWith("exodite")), race).toEqual([]);
    expect(archetypesForRace("human").length).toBeGreaterThan(0);
  });
});

describe("Раса Экзодит заполнена по книге", () => {
  const race = docs("races").find(d => d.system?.key === "exodite");
  const entries = race.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);

  it("Характеристики и броски", () => {
    expect(race.system.chars).toEqual({ ws: 30, bs: 30, s: 25, t: 30, ag: 30, int: 30, per: 35, wp: 30, fel: 25 });
    expect([race.system.bonusRolls, race.system.bonusPoints, race.system.charShift]).toEqual([2, 7, 1]);
  });

  it("Навыки: 4 Ремесла, два из них +10; Черты и Таланты ведут на живые записи", () => {
    expect(entries.filter(e => e.skillKey === "trade").map(e => [e.specChoiceCount, e.rank])).toEqual([[2, "trained"], [2, "knows"]]);
    const ids = new Set([...docs("traits"), ...docs("talents")].map(d => d._id));
    const linked = entries.filter(e => ["trait", "talent"].includes(e.kind));
    expect(linked.filter(e => !ids.has(e.sourceUuid.split(".").at(-1))).map(e => e.sourceName)).toEqual([]);
    expect(linked.filter(e => e.kind === "talent")).toHaveLength(7);
  });
});

// Мастер выдаёт Навыки Архетипа только из вкладки МЕХАНИКА: текст system.skills
// он не читает, и Навыки Экзодитов молча пропадали.
describe("Архетипы Экзодита выдают Навыки через Механику", () => {
  const archs = docs("archetypes").filter(d => d.system?.race === "exodite");
  const groups = key => archs.find(d => d.system.key === key).flags["warhammer-dbc"].mechanics;

  it("ни один Навык не остался текстом", () => {
    expect(archs).toHaveLength(7);
    for (const d of archs) {
      expect(d.system.skills, d.name).toBe("");
      expect(groups(d.system.key).flatMap(g => g.entries).some(e => e.kind === "skill"), d.name).toBe(true);
    }
  });

  it("Погонщик выбирает Выживание +20 или Зверей +20, Драконий Воин — куда +3", () => {
    const or = key => groups(key).filter(g => g.operator === "OR").map(g => g.entries.map(e => [e.skillKey || e.charKey, e.rank, e.value]));
    expect(or("exoditeRider").map(g => g.map(([k, r]) => [k, r]))).toEqual([[["survival", "veteran"], ["scholasticLore", "veteran"]]]);
    expect(or("exoditeDragonWarrior")[1].map(([k, , v]) => [k, v])).toEqual([["s", 3], ["t", 3], ["bs", 3]]);
  });

  it("Певец Камня: Пси-Рейтинг 3 и 1250 опыта на Психосилы", () => {
    const e = groups("exoditeStoneSinger").flatMap(g => g.entries);
    expect(e.find(x => /^Psy Rating/.test(x.sourceName || "")).rating).toBe(3);
    expect(e.find(x => x.equipCategoryPack === "psychic-powers").equipBudgetValue).toBe(1250);
  });
});
