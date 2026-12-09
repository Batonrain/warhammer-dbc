// test/combat/inspiring-presence.test.mjs
//
// Вдохновляющее Присутствие (Чемпион, корбук стр. 15): союзник в поле зрения
// Чемпиона тратит его Очко Бесчестья на переброс.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { canInspire, inspireBlockReason, INSPIRING_PRESENCE } from "../../module/rules/inspiring-presence.mjs";
import { inspiringChampionsFor, spendInspiringInfamy } from "../../module/combat/inspiring-presence.mjs";

const capTrait = key => ({
  id: `trait-${key}`, name: key, type: "trait", system: {},
  flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
    { id: "e", kind: "capability", capabilityKey: key, label: "" }] }] } },
  getFlag: () => undefined
});

function actor(id, { champion = false, fate = 0, owner = true } = {}) {
  const a = {
    id, uuid: `Actor.${id}`, name: id, type: "character", isOwner: owner,
    system: { fate: { value: fate } },
    items: champion ? [capTrait(INSPIRING_PRESENCE)] : [],
    getFlag: () => undefined,
    async update(data) { for (const [k, v] of Object.entries(data)) if (k === "system.fate.value") a.system.fate.value = v; }
  };
  return a;
}

const token = (a, x, { disposition = 1, rotation = 0, angle = 360 } = {}) => ({
  actor: a,
  document: { id: `tok-${a.id}`, x, y: 0, width: 1, height: 1, elevation: 0, disposition, rotation, sight: { range: 0, angle } }
});

let savedCanvas, savedGame, savedGetProperty;
beforeEach(() => {
  resetCaptured();
  savedCanvas = globalThis.canvas;
  savedGame = globalThis.game;
  // Заглушка getProperty всегда отдаёт undefined — списанию пула нужен
  // настоящий путь «system.fate.value».
  savedGetProperty = foundry.utils.getProperty;
  foundry.utils.getProperty = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
});
afterEach(() => {
  globalThis.canvas = savedCanvas;
  globalThis.game = savedGame;
  foundry.utils.getProperty = savedGetProperty;
});

function scene(tokens) {
  globalThis.canvas = { tokens: { placeables: tokens }, scene: { grid: { size: 100, distance: 1 } } };
}

describe("canInspire / inspireBlockReason", () => {
  it("союзник в поле зрения — да; сам Чемпион, враг, вне зрения — нет", () => {
    expect(canInspire({ sameActor: false, relation: "ally", inSight: true })).toBe(true);
    expect(canInspire({ sameActor: true, relation: "ally", inSight: true })).toBe(false);
    expect(canInspire({ sameActor: false, relation: "enemy", inSight: true })).toBe(false);
    expect(canInspire({ sameActor: false, relation: "ally", inSight: false })).toBe(false);
  });
  it("причина недоступности: нет Очков / некому списать", () => {
    expect(inspireBlockReason({ pool: 0, canSpend: true })).toMatch(/нет Очков/);
    expect(inspireBlockReason({ pool: 2, canSpend: false })).toMatch(/нет ГМа/);
    expect(inspireBlockReason({ pool: 2, canSpend: true })).toBe("");
  });
});

describe("inspiringChampionsFor — сцена", () => {
  it("союзный Чемпион рядом — предлагается, с числом Очков", () => {
    const champ = actor("champ", { champion: true, fate: 2 });
    const ally = actor("ally");
    scene([token(champ, 0), token(ally, 300)]);
    const list = inspiringChampionsFor(ally);
    expect(list.map(c => c.actor.id)).toEqual(["champ"]);
    expect(list[0].pool).toBe(2);
    expect(list[0].reason).toBe("");
  });

  it("враждебный токен Чемпиона — нет", () => {
    const champ = actor("champ", { champion: true, fate: 2 });
    const ally = actor("ally");
    scene([token(champ, 0, { disposition: -1 }), token(ally, 300)]);
    expect(inspiringChampionsFor(ally)).toEqual([]);
  });

  it("далеко за пределом обзора (30 м по умолчанию) — нет", () => {
    const champ = actor("champ", { champion: true, fate: 2 });
    const ally = actor("ally");
    scene([token(champ, 0), token(ally, 100 * 50)]);
    expect(inspiringChampionsFor(ally)).toEqual([]);
  });

  it("персонаж без Черты — не Чемпион", () => {
    const other = actor("other", { fate: 2 });
    const ally = actor("ally");
    scene([token(other, 0), token(ally, 300)]);
    expect(inspiringChampionsFor(ally)).toEqual([]);
  });

  it("сам Чемпион своим тестом — не через эту строку", () => {
    const champ = actor("champ", { champion: true, fate: 2 });
    scene([token(champ, 0)]);
    expect(inspiringChampionsFor(champ)).toEqual([]);
  });
});

describe("spendInspiringInfamy", () => {
  it("владелец Чемпиона — Очко списывается сразу", async () => {
    const champ = actor("champ", { champion: true, fate: 2 });
    const res = await spendInspiringInfamy(champ, actor("ally"));
    expect(res).toMatchObject({ poolValue: 1, relayed: false, tempSpent: 0 });
    expect(champ.system.fate.value).toBe(1);
  });

  it("чужой Чемпион — просьба к ГМу по сокету", async () => {
    const sent = [];
    globalThis.game = { ...savedGame, users: { activeGM: { id: "gm" } }, user: { id: "u1" },
      socket: { emit: (_ch, data) => sent.push(data) } };
    const champ = actor("champ", { champion: true, fate: 2, owner: false });
    const res = await spendInspiringInfamy(champ, actor("ally"));
    expect(res.relayed).toBe(true);
    expect(sent[0]).toMatchObject({ action: "inspiringPresenceSpend", championUuid: "Actor.champ", borrowerUuid: "Actor.ally" });
  });

  it("чужой Чемпион и нет ГМа — не списать", async () => {
    globalThis.game = { ...savedGame, users: { activeGM: null } };
    const champ = actor("champ", { champion: true, fate: 2, owner: false });
    expect(await spendInspiringInfamy(champ, actor("ally"))).toBeNull();
  });
});

// Sahara 596-r13: «За Гранью Человека» оставил первый результат — Очко
// возвращается Чемпиону; чужим клиентом — через ГМа, раз на карточку.
import { applyInspiringRefundRelay, CHAMP_REFUND_FLAG } from "../../module/combat/inspiring-presence.mjs";

describe("applyInspiringRefundRelay", () => {
  let savedFromUuid;
  beforeEach(() => { savedFromUuid = globalThis.fromUuid; });
  afterEach(() => { globalThis.fromUuid = savedFromUuid; });

  function setup({ championUuid = "Actor.champ", ownsBorrower = true } = {}) {
    const champ = actor("champ", { champion: true, fate: 0 });
    champ.system.fate.max = 3;
    const ally = actor("ally");
    ally.testUserPermission = () => ownsBorrower;
    globalThis.fromUuid = async u => ({ "Actor.champ": champ, "Actor.ally": ally })[u] ?? null;
    const message = {
      id: "m1", flags: { "warhammer-dbc": { beyondHumanReroll: { actorUuid: "Actor.ally", championUuid } } },
      getFlag(ns, k) { return this.flags[ns]?.[k]; },
      async setFlag(ns, k, v) { this.flags[ns][k] = v; }
    };
    globalThis.game = { ...savedGame, messages: { get: id => (id === "m1" ? message : null) } };
    return { champ, message };
  }

  it("Очко возвращается Чемпиону один раз на карточку", async () => {
    const { champ, message } = setup();
    const player = { isGM: false };
    await applyInspiringRefundRelay({ messageId: "m1", championUuid: "Actor.champ" }, player);
    await applyInspiringRefundRelay({ messageId: "m1", championUuid: "Actor.champ" }, player);
    expect(champ.system.fate.value).toBe(1);
    expect(message.flags["warhammer-dbc"][CHAMP_REFUND_FLAG]).toBe(true);
  });

  it("карточка тратила Очко другого Чемпиона — отказ", async () => {
    const { champ } = setup({ championUuid: "Actor.other" });
    await applyInspiringRefundRelay({ messageId: "m1", championUuid: "Actor.champ" }, { isGM: false });
    expect(champ.system.fate.value).toBe(0);
  });

  it("просящий не владеет перебрасывавшим — отказ", async () => {
    const { champ } = setup({ ownsBorrower: false });
    await applyInspiringRefundRelay({ messageId: "m1", championUuid: "Actor.champ" }, { isGM: false });
    expect(champ.system.fate.value).toBe(0);
  });
});

// Мелочь ревью 596-r13 (Разобрать 30.11 23:30): Очко чужого Чемпиона списывает
// ГМ — если оно было временным (Глас Божий и т.п.), игрок этого не знал, и
// «оставить первый» возвращало его в постоянный пул. Теперь ГМ запоминает
// откуда списал (по spendId запроса), и возврат идёт туда же.
import { applyInspiringSpendRelay, relayedSpendOf } from "../../module/combat/inspiring-presence.mjs";

describe("временное Очко Чемпиона через ГМа", () => {
  let savedFromUuid;
  beforeEach(() => { savedFromUuid = globalThis.fromUuid; });
  afterEach(() => { globalThis.fromUuid = savedFromUuid; });

  function champWithTemp() {
    const champ = actor("champ", { champion: true, fate: 2 });
    champ.system.fate.max = 3;
    champ.flags = { "warhammer-dbc": { tempInfamy: { amount: 1, source: "Глас Божий", restriction: "" } } };
    champ.getFlag = (ns, k) => champ.flags[ns]?.[k];
    champ.setFlag = async (ns, k, v) => { champ.flags[ns][k] = v; };
    champ.unsetFlag = async (ns, k) => { delete champ.flags[ns][k]; };
    return champ;
  }

  it("игрок шлёт spendId; ГМ списал временное — запись запомнена", async () => {
    const champ = champWithTemp();
    const ally = actor("ally");
    ally.testUserPermission = () => true;
    const sent = [];
    globalThis.game = { ...savedGame, users: { activeGM: { id: "gm" } }, user: { id: "u1" }, socket: { emit: (_, d) => sent.push(d) } };
    const notOwned = { ...champ, isOwner: false };
    const r = await spendInspiringInfamy(notOwned, ally);
    expect(r.relayed).toBe(true);
    expect(r.spendId).toBeTruthy();
    expect(sent[0].spendId).toBe(r.spendId);
    globalThis.fromUuid = async u => ({ "Actor.champ": champ, "Actor.ally": ally })[u] ?? null;
    await applyInspiringSpendRelay(sent[0], { isGM: false });
    expect(champ.flags["warhammer-dbc"].tempInfamy).toBeUndefined();
    expect(champ.system.fate.value).toBe(2);
    expect(relayedSpendOf(champ, r.spendId)).toMatchObject({ temp: true, source: "Глас Божий" });
  });

  it("возврат через ГМа по spendId — во временный запас, не в постоянный", async () => {
    const champ = champWithTemp();
    champ.flags["warhammer-dbc"] = { inspireRelaySpends: { s1: { temp: true, source: "Глас Божий", restriction: "" } } };
    const ally = actor("ally");
    ally.testUserPermission = () => true;
    globalThis.fromUuid = async u => ({ "Actor.champ": champ, "Actor.ally": ally })[u] ?? null;
    const message = {
      id: "m2", flags: { "warhammer-dbc": { beyondHumanReroll: { actorUuid: "Actor.ally", championUuid: "Actor.champ", championSpendId: "s1" } } },
      getFlag(ns, k) { return this.flags[ns]?.[k]; },
      async setFlag(ns, k, v) { this.flags[ns][k] = v; }
    };
    globalThis.game = { ...savedGame, messages: { get: id => (id === "m2" ? message : null) } };
    await applyInspiringRefundRelay({ messageId: "m2", championUuid: "Actor.champ" }, { isGM: false });
    expect(champ.system.fate.value).toBe(2);
    expect(champ.flags["warhammer-dbc"].tempInfamy).toMatchObject({ amount: 1, source: "Глас Божий" });
    expect(relayedSpendOf(champ, "s1")).toBeNull();
  });
});
