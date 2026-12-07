// Скульптор Плоти, Foundry-обвязка (аудит 32): что кнопки пишут в акторов и
// когда отказывают. Арифметика (rules/flesh-sculptor-talents.mjs) — в своих тестах.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

const NS = "warhammer-dbc";
const calls = { pay: [], infamy: [], gain: [], spend: [], deceased: [], heal: [] };
let rollResult = { success: true, deg: 0 };
const rollCultTest = vi.fn(async () => rollResult);

vi.mock("../../module/combat/cult-common.mjs", async orig => ({
  ...(await orig()),
  rollCultTest: (...a) => rollCultTest(...a),
  payActions: vi.fn(async (_a, n) => { calls.pay.push(n); return true; }),
  askChoice: vi.fn(async () => "infamy"),
  askNumber: vi.fn(async (_t, _l, { max }) => max),
  cultCard: vi.fn(async () => {})
}));
vi.mock("../../module/apps/infamy-points.mjs", async orig => ({
  ...(await orig()),
  actorInfamyValue: a => Number(a?.system?.infamy) || 0,
  changeActorInfamy: vi.fn(async (_a, d) => { calls.infamy.push(d); })
}));
vi.mock("../../module/apps/resource-pools.mjs", async orig => ({
  ...(await orig()),
  gainResource: vi.fn(async (_a, k, n) => { calls.gain.push([k, n]); return { after: n, max: 10 }; }),
  spendResource: vi.fn(async (_a, k, n) => { calls.spend.push([k, n]); return true; })
}));
vi.mock("../../module/rules/resource-pools.mjs", async orig => ({
  ...(await orig()),
  resourcePoolValue: (a, k) => Number(a?.system?.resourcePools?.[k]) || 0
}));
vi.mock("../../module/sheets/tabs/body.mjs", async orig => ({
  ...(await orig()),
  setDeceased: vi.fn(async (a, v) => { calls.deceased.push([a.name, v]); })
}));
vi.mock("../../module/combat/heal-target.mjs", async orig => ({
  ...(await orig()),
  healActor: vi.fn(async (a, n) => { calls.heal.push([a.name, n]); })
}));
vi.mock("../../module/combat/secondary-crit.mjs", async orig => ({
  ...(await orig()),
  secondaryCritHtml: vi.fn(async () => "")
}));

const fs = await import("../../module/combat/flesh-sculptor.mjs");

// Трейты компендиума traits (id и имена — packs-src/traits).
const PACK = {
  AE4vEU0dsm1gU2UA: { name: "Amphibious / Амфибия", type: "trait", system: { hasRating: false } },
  bvO8S59a6fOSBXcK: { name: "Natural Armour / Естественная Броня (X)", type: "trait", system: { hasRating: true, rating: 1 } },
  z0ktCYeNDSOBiyeL: { name: "Sycophant / Подхалим", type: "trait", system: {} },
  bT9oct32j6wei1RX: { name: "Monodevotant / Монозависимый", type: "trait", system: {} }
};

function mkItem({ id, name, type, system = {}, flags = {} }) {
  return { id, name, type, system, flags: { [NS]: { ...(flags[NS] ?? {}) } },
    getFlag(ns, k) { return this.flags[ns]?.[k]; } };
}
const grant = (id, key, rating, flag = "fleshmoldGrant") =>
  mkItem({ id, name: `${key} trait`, type: "trait", system: { rating }, flags: { [NS]: { [flag]: { key } } } });

function mkActor({ name, uuid = `Actor.${name}`, items = [], flags = {}, system = {}, isOwner = true }) {
  return {
    name, uuid, isOwner, system, flags: { [NS]: { ...flags } }, items: [...items],
    updates: [], created: [], deleted: [],
    getFlag(ns, k) { return this.flags[ns]?.[k]; },
    async update(u) {
      this.updates.push(u);
      for (const [k, v] of Object.entries(u)) if (k.startsWith(`flags.${NS}.`)) this.flags[NS][k.slice(NS.length + 7)] = v;
    },
    async createEmbeddedDocuments(_t, data) {
      this.created.push(...data);
      for (const d of data) this.items.push(mkItem({ ...d, id: `new${this.items.length}` }));
    },
    async deleteEmbeddedDocuments(_t, ids) {
      this.deleted.push(...ids);
      this.items = this.items.filter(i => !ids.includes(i.id));
    }
  };
}
const talent = name => mkItem({ id: name, name, type: "talent" });
const trait = name => mkItem({ id: name, name, type: "trait" });
const RITE = () => trait("Rite of Fleshmolding / Ритуал Лепки Плоти");
const MALLEABLE = () => trait("Insanely Malleable / Безумно Податливый");

const prompts = [];
const api = globalThis.foundry.applications.api.DialogV2;
const target = a => { globalThis.game.user = { isGM: false, targets: new Set(a ? [{ actor: a }] : []) }; };

beforeEach(() => {
  resetCaptured();
  for (const k of Object.keys(calls)) calls[k].length = 0;
  rollCultTest.mockClear();
  rollResult = { success: true, deg: 0 };
  prompts.length = 0;
  api.prompt = vi.fn(async () => prompts.shift() ?? null);
  globalThis.fromUuid = async uuid => {
    const d = PACK[String(uuid).split(".").pop()];
    return d ? { toObject: () => structuredClone({ _id: "x", flags: {}, ...d }) } : null;
  };
  target(null);
});
afterEach(() => { delete api.prompt; });

describe("Ритуал Лепки Плоти", () => {
  it("Успех: подопытному пишется max(прежние, новые) Успехов, старые Трейты ритуала заменяются раскладкой", async () => {
    const sculptor = mkActor({ name: "Скульптор", items: [RITE()] });
    const subj = mkActor({ name: "Подопытный", flags: { fleshmold: { successes: 5 } }, items: [grant("old1", "sturdy", 1)] });
    target(subj);
    rollResult = { success: true, deg: 2 };
    captured.nextRoll = 1; // 1d5 за единственного донора
    prompts.push({ donors: 1, friends: 0, unwilling: false, appolyon: false }, { armour: 3, amphibious: 1 });
    await fs.useFleshmolding(sculptor);
    expect(subj.flags[NS].fleshmold).toEqual({ successes: 5, sculptor: sculptor.uuid });
    expect(subj.deleted).toEqual(["old1"]);
    expect(subj.created.map(d => [d.name, d.system.rating ?? null, d.flags[NS].fleshmoldGrant.key]))
      .toEqual([["Amphibious / Амфибия", null, "amphibious"], ["Natural Armour / Естественная Броня (X)", 3, "armour"]]);
  });

  it("раскладка дороже запаса — ничего не снимается и не выдаётся", async () => {
    const sculptor = mkActor({ name: "Скульптор", items: [RITE()] });
    const subj = mkActor({ name: "Подопытный", items: [grant("old1", "sturdy", 1)] });
    target(subj);
    rollResult = { success: true, deg: 1 };
    captured.nextRoll = 1;
    prompts.push({ donors: 1, friends: 0, unwilling: false, appolyon: false }, { armour: 3 }); // стоит 3, есть 2
    await fs.useFleshmolding(sculptor);
    expect(subj.deleted).toEqual([]);
    expect(subj.created).toEqual([]);
    expect(captured.warnings.some(w => w.includes("стоит 3"))).toBe(true);
  });

  it("на себе без Нарцисса — отказ до теста", async () => {
    const sculptor = mkActor({ name: "Скульптор", items: [RITE()] });
    target(sculptor);
    await fs.useFleshmolding(sculptor);
    expect(rollCultTest).not.toHaveBeenCalled();
    expect(captured.warnings.join()).toContain("Нарцисс");
  });

  it("Провал с Аполионом: Очко Бесчестия списано, Трейты ритуала сняты, Успехи обнулены, подопытный мёртв", async () => {
    const sculptor = mkActor({ name: "Скульптор", items: [RITE(), talent("Appolyon / Аполион")], system: { infamy: 1 } });
    const subj = mkActor({ name: "Подопытный", flags: { fleshmold: { successes: 4 } },
      items: [grant("g1", "armour", 2), grant("t1", "sturdy", 1, "fleshmoldTemp")] });
    target(subj);
    rollResult = { success: false, deg: 1 };
    captured.nextRoll = 5;
    prompts.push({ donors: 1, friends: 0, unwilling: false, appolyon: true });
    await fs.useFleshmolding(sculptor);
    expect(calls.infamy).toEqual([-1]);
    expect(subj.deleted).toEqual(["g1"]); // временные (Безумно Податливый) не трогаются
    expect(subj.flags[NS].fleshmold.successes).toBe(0);
    expect(calls.deceased).toEqual([["Подопытный", true]]);
  });

  it("Аполион без Очка Бесчестия — отказ до теста", async () => {
    const sculptor = mkActor({ name: "Скульптор", items: [RITE(), talent("Appolyon / Аполион")], system: { infamy: 0 } });
    target(mkActor({ name: "Подопытный" }));
    prompts.push({ donors: 1, friends: 0, unwilling: false, appolyon: true });
    await fs.useFleshmolding(sculptor);
    expect(rollCultTest).not.toHaveBeenCalled();
    expect(calls.infamy).toEqual([]);
  });
});

describe("Безумно Податливый", () => {
  it("с Эйдолоном и без Бесчестия платит Плотью; временные Успехи копятся", async () => {
    const a = mkActor({ name: "Скульптор", items: [MALLEABLE(), talent("Eidolon / Эйдолон")],
      system: { infamy: 0, resourcePools: { flesh: 2 } }, flags: { malleable: { temp: 1 } } });
    rollResult = { success: true, deg: 2 };
    await fs.useInsanelyMalleable(a); // окно раскладки закрыто — Трейты не выдаются
    expect(calls.spend).toEqual([["flesh", 1]]);
    expect(calls.infamy).toEqual([]);
    expect(a.flags[NS].malleable.temp).toBe(3);
  });

  it("ни Плоти, ни Бесчестия — отказ до оплаты действия", async () => {
    const a = mkActor({ name: "Скульптор", items: [MALLEABLE()], system: { infamy: 0 } });
    await fs.useInsanelyMalleable(a);
    expect(calls.pay).toEqual([]);
    expect(rollCultTest).not.toHaveBeenCalled();
  });

  it("час: Провалы снимают Успехи, лишние последние Трейты уходят", async () => {
    const a = mkActor({ name: "Скульптор", flags: { malleable: { temp: 3 } },
      items: [grant("t1", "amphibious", 1, "fleshmoldTemp"), grant("t2", "armour", 2, "fleshmoldTemp"), grant("g1", "flyer", 3)] });
    rollResult = { success: false, deg: 2 };
    await fs.malleableHour(a);
    expect(a.flags[NS].malleable.temp).toBe(1);
    expect(a.deleted).toEqual(["t2"]);
  });

  it("перераспределение без Нарцисса не трогает постоянные Успехи", async () => {
    const a = mkActor({ name: "Скульптор", items: [MALLEABLE()], flags: { fleshmold: { successes: 4 } } });
    rollResult = { success: true, deg: 1 };
    await fs.malleableRedistribute(a);
    expect(api.prompt).not.toHaveBeenCalled();
    expect(captured.warnings.join()).toContain("Перекладывать нечего");
  });
});

describe("Эйдолон", () => {
  it("поглощение: Плоть += T.b жертвы; чужую жертву мёртвой не отмечает", async () => {
    const a = mkActor({ name: "Скульптор", items: [talent("Eidolon / Эйдолон")] });
    const victim = mkActor({ name: "Жертва", isOwner: false, system: { characteristics: { t: { total: 42, bonus: 4 } } } });
    target(victim);
    rollResult = { success: true, deg: 1 };
    await fs.eidolonAbsorb(a);
    expect(calls.gain).toEqual([["flesh", 4]]);
    expect(calls.deceased).toEqual([]);
  });

  it("лечение: не больше Плоти и не больше Ран сверх касания Парии", async () => {
    const a = mkActor({ name: "Скульптор", items: [talent("Eidolon / Эйдолон")],
      system: { resourcePools: { flesh: 5 }, wounds: { max: 10, value: 7, critical: 0 } } });
    const { PARIAH_SCAR_FLAG } = await import("../../module/rules/null-zones.mjs");
    a.flags[NS] = { [PARIAH_SCAR_FLAG]: 1 };
    await fs.eidolonHeal(a);
    expect(calls.spend).toEqual([["flesh", 2]]);
    expect(calls.heal).toEqual([["Скульптор", 2]]);
  });
});

describe("Скульптурит", () => {
  it("выдаёт только недостающий Трейт и ставит метку Скульптора", async () => {
    const a = mkActor({ name: "Скульптор", items: [talent("Sculpturite / Скульптурит")] });
    const m = mkActor({ name: "Миньон", items: [trait("Sycophant / Подхалим")] });
    target(m);
    await fs.makeSculpturite(a);
    expect(m.created.map(d => d.name)).toEqual(["Monodevotant / Монозависимый"]);
    expect(m.flags[NS].sculpturiteOf).toBe(a.uuid);
  });

  it("перераспределение на чужом Скульптурите — отказ до оплаты", async () => {
    const a = mkActor({ name: "Скульптор", items: [talent("Sculpturite / Скульптурит")], system: { corruptionBonus: 3 } });
    target(mkActor({ name: "Миньон", flags: { sculpturiteOf: "Actor.другой", fleshmold: { successes: 3 } } }));
    await fs.redistributeSculpturite(a);
    expect(calls.pay).toEqual([]);
    expect(rollCultTest).not.toHaveBeenCalled();
  });

  it("перераспределение на своём: тест с +Cor.b×5 и раскладка на запас Успехов", async () => {
    const a = mkActor({ name: "Скульптор", items: [talent("Sculpturite / Скульптурит")], system: { corruptionBonus: 3 } });
    const m = mkActor({ name: "Миньон", flags: { sculpturiteOf: "Actor.Скульптор", fleshmold: { successes: 3 } } });
    target(m);
    rollResult = { success: true, deg: 1 };
    prompts.push({ armour: 3 });
    await fs.redistributeSculpturite(a);
    expect(rollCultTest.mock.calls[0][1].extraMod).toBe(15);
    expect(m.created.map(d => d.system.rating)).toEqual([3]);
  });
});
