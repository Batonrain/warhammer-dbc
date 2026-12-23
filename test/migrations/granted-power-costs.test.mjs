// test/migrations/granted-power-costs.test.mjs
//
// Силы, которые архетип уже выдал с книжной ценой, списывали опыт (t qcvh).
// Миграция обнуляет цену ТОЛЬКО им: купленная сила, чужая копия без источника на
// листе и плата за Руну остаются как были.

import "../support/foundry-stub.mjs";

import { describe, it, expect, afterEach } from "vitest";
import { grantedPowerCostUpdates, migrateGrantedPowerCosts } from "../../module/migrations/granted-power-costs.mjs";
import { zeroCostTechPowers } from "../../module/migrations/tech-power-costs.mjs";

const NS = "warhammer-dbc";
const ARCH = { id: "arch", type: "archetype", system: {}, flags: {} };
const power = (id, cost, grantedByItem, over = {}) => ({ id, type: "psychicPower", name: id,
  system: { cost, runeLearnCost: 0 }, flags: { [NS]: grantedByItem ? { grantedByItem, equipEntryId: "e1" } : {} }, ...over });

describe("grantedPowerCostUpdates", () => {
  it("обнуляет выданные психосилы и техночудеса, купленные не трогает", () => {
    const items = [ARCH, power("free", 200, "arch"), power("freeTech", 500, "arch", { type: "techPower" }), power("bought", 300, null)];
    expect(grantedPowerCostUpdates(items)).toEqual([
      { _id: "free", "system.cost": 0 }, { _id: "freeTech", "system.cost": 0 }
    ]);
  });

  it("источника на листе нет (силу перетащили с чужого листа) — отличить от покупки нельзя, цена остаётся", () => {
    expect(grantedPowerCostUpdates([power("dragged", 200, "someoneElse")])).toEqual([]);
  });

  it("плата за Руну (runeLearnCost) — настоящая трата игрока, в правку не входит", () => {
    const [upd] = grantedPowerCostUpdates([ARCH, power("free", 200, "arch", { system: { cost: 200, runeLearnCost: 50 } })]);
    expect(Object.keys(upd)).toEqual(["_id", "system.cost"]);
  });

  it("прочее выданное со своей ценой не трогает", () => {
    expect(grantedPowerCostUpdates([ARCH, power("tal", 100, "arch", { type: "talent" })])).toEqual([]);
  });

  it("идемпотентна: на обнулённой силе правок нет", () => {
    expect(grantedPowerCostUpdates([ARCH, power("free", 0, "arch")])).toEqual([]);
  });
});

describe("migrateTechPowerCosts не возвращает цену выданному техночуду", () => {
  it("cost 0 у выданного — не «непроставленная цена»", () => {
    const items = [power("free", 0, "arch", { type: "techPower" }), power("old", 0, null, { type: "techPower" })];
    expect(zeroCostTechPowers(items).map(i => i.id)).toEqual(["old"]);
  });
});

describe("migrateGrantedPowerCosts", () => {
  const saved = { game: globalThis.game, ui: globalThis.ui };
  afterEach(() => { globalThis.game = saved.game; globalThis.ui = saved.ui; });

  const actorWith = (name, items, { fail = false } = {}) => ({ id: name, name, items, calls: [],
    async updateEmbeddedDocuments(_t, updates) {
      if (fail) throw new Error("boom");
      this.calls.push(updates);
      for (const u of updates) items.find(i => i.id === u._id).system.cost = u["system.cost"];
    } });
  const world = (actors, tokens = []) => {
    globalThis.game = { user: { isGM: true }, actors, scenes: [{ name: "Сцена", tokens: { contents: tokens } }] };
    globalThis.ui = { notifications: { info: () => {}, warn: () => {} } };
  };

  it("сбой на одном акторе не мешает остальным и попадает в failed", async () => {
    const bad = actorWith("bad", [ARCH, power("a", 200, "arch")], { fail: true });
    const good = actorWith("good", [ARCH, power("b", 200, "arch"), power("c", 300, null)]);
    world([bad, good]);
    expect(await migrateGrantedPowerCosts()).toEqual({ updated: 1, failed: 1 });
    expect(good.items.map(i => i.system.cost)).toEqual([undefined, 0, 300]);
  });

  it("несвязанный токен: правится только сила из дельты, источник виден у базового актора", async () => {
    // Архетип унаследован от базового актора, в дельте — только сила «own».
    const actor = actorWith("токен", [ARCH, power("inherited", 200, "arch"), power("own", 200, "arch")]);
    const tokenDoc = { id: "t", name: "токен", actorLink: false, actor, delta: { _source: { items: [{ _id: "own" }] } } };
    world([], [tokenDoc]);
    expect(await migrateGrantedPowerCosts({ tokensOnly: true })).toEqual({ updated: 1, failed: 0 });
    expect(actor.calls).toEqual([[{ _id: "own", "system.cost": 0 }]]);
  });

  it("повторный прогон ничего не пишет", async () => {
    const actor = actorWith("a", [ARCH, power("b", 200, "arch")]);
    world([actor]);
    await migrateGrantedPowerCosts();
    expect(await migrateGrantedPowerCosts()).toEqual({ updated: 0, failed: 0 });
    expect(actor.calls).toHaveLength(1);
  });
});
