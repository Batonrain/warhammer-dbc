// test/rules/crawler.test.mjs — Ползун (core-12-m п.9): Бег или Натиск раз в 2 Раунда.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { crawlerMoveBan, markCrawlerMove, isCrawler } from "../../module/rules/crawler.mjs";

const crawler = () => {
  const flags = {};
  return { items: [{ type: "trait", name: "Crawler / Ползун", system: {} }],
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
};
const combat = round => ({ id: "c1", round, started: true });

describe("Ползун", () => {
  it("опознаётся по Трейту", () => { expect(isCrawler(crawler())).toBe(true); });
  it("Бег в Раунде 3 — в Раунде 4 нельзя, в Раунде 5 можно", async () => {
    const a = crawler();
    expect(crawlerMoveBan(a, combat(3))).toBe("");
    await markCrawlerMove(a, combat(3));
    expect(crawlerMoveBan(a, combat(4))).toMatch(/раз в 2 Раунда/);
    expect(crawlerMoveBan(a, combat(5))).toBe("");
  });
  it("вне боя и в другом бою — без ограничения", async () => {
    const a = crawler();
    await markCrawlerMove(a, combat(3));
    expect(crawlerMoveBan(a, null)).toBe("");
    expect(crawlerMoveBan(a, { id: "c2", round: 3, started: true })).toBe("");
  });
});

// Stuff of Nightmares (core-12-m п.9): Кровотечение, Обескровливание, Оглушение.
import { isImmuneToCondition } from "../../module/rules/condition-guards.mjs";
import { temperatureImmunity } from "../../module/combat/temperature-hazard.mjs";
describe("Существо из Кошмаров", () => {
  const son = { system: {}, items: [{ type: "trait", name: "Stuff of Nightmares / Существо из Кошмаров", system: {}, getFlag: () => undefined }] };
  it("не Оглушается и не истекает кровью", () => {
    expect(isImmuneToCondition(son, "stunned")).toBe(true);
    expect(isImmuneToCondition(son, "bleeding")).toBe(true);
    expect(isImmuneToCondition(son, "haemorrhaging")).toBe(true);
    expect(isImmuneToCondition(son, "prone")).toBe(false);
  });
  it("иммунен к экстремальным температурам", () => {
    expect(temperatureImmunity(son)).toMatch(/Кошмаров/);
  });
});

// Холодная Кровь (стр. 351): иммунитет только к экстремальному холоду, не к жаре.
import { temperatureImmunity as tImm } from "../../module/combat/temperature-hazard.mjs";
describe("Холодная Кровь: env.coldImmune", () => {
  const actor = { items: [{ id: "cb", name: "Cold Blood / Холодная Кровь", type: "psychicPower", system: { isSustained: true },
    flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
      { id: "e", kind: "capability", capabilityKey: "env.coldImmune", label: "" }] }] } } }], system: {} };
  it("холод — иммунитет, жара — нет", () => {
    expect(tImm(actor, "cold")).toContain("холоду");
    expect(tImm(actor, "hot")).toBe("");
  });
});
