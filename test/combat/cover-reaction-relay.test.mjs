// test/combat/cover-reaction-relay.test.mjs
//
// QA 27.12 (фидбек п. 4): «Прикрытие» отряда — Уклоняется игрок, Реакцию отдаёт товарищ, которым он не
// владеет. Прямая запись чужого актора у игрока отбивалась («lacks permission»), Реакция не списывалась.
// Теперь такую Реакцию списывает ГМ (сокет coverReaction → applyRelayedCoverReaction), сверив отбор сам.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import "../support/foundry-stub.mjs";
import { resetCaptured, captured } from "../support/foundry-stub.mjs";

const spent = [];
vi.mock("../../module/combat/facing.mjs", async orig => ({ ...(await orig()), tokenDistance: () => 1 }));
vi.mock("../../module/combat/action-economy.mjs", async orig => ({
  ...(await orig()),
  canSpendReaction: a => (a.system.reactions?.value ?? 0) > 0,
  spendReaction: async a => { spent.push(a.uuid); return true; }
}));

const { borrowCoverReaction, applyRelayedCoverReaction } = await import("../../module/combat/command-state.mjs");
const { GM_HANDLERS } = await import("../../module/socket-handlers.mjs");

function doc(uuid, type, system, extra = {}) {
  const flags = {};
  return {
    uuid, type, name: uuid, isOwner: true, items: [], system, flags,
    getFlag: (_ns, k) => flags[k], async setFlag(_ns, k, v) { flags[k] = v; }, async unsetFlag(_ns, k) { delete flags[k]; },
    async update() {}, getActiveTokens: () => [{ document: { uuid: `${uuid}.tok` } }], ...extra
  };
}

let me, mate, sarge, squad, emitted, real;
const player = { id: "p1", isGM: false };

beforeEach(() => {
  resetCaptured(); spent.length = 0; emitted = [];
  me = doc("Actor.me", "character", { characteristics: { wp: { total: 30 } }, conditions: {}, reactions: { value: 0 } },
    { testUserPermission: u => u === player });
  mate = doc("Actor.mate", "character", { characteristics: { wp: { total: 30 } }, conditions: {}, reactions: { value: 1 } },
    { isOwner: false, testUserPermission: () => false });
  sarge = doc("Actor.c", "character", { characteristics: { wp: { total: 50 }, fel: { bonus: 4 } }, conditions: {},
    command: { presence: {}, shortCommand: {}, detailCommand: {} } });
  squad = doc("Actor.sq", "squad", {
    posts: { commander: { uuid: "Actor.c" } },
    members: [{ id: "m1", uuid: "Actor.me" }, { id: "m2", uuid: "Actor.mate" }],
    presence: { active: false },
    shortCommand: { active: false },
    detailCommand: { active: true, picks: ["cover"], giverUuid: "Actor.c", combatId: "cb", round: 1, coverSuccesses: 3 }
  });
  real = { fromUuidSync: globalThis.fromUuidSync, actors: game.actors, combat: game.combat, socket: game.socket, cm: globalThis.ChatMessage,
    users: game.users };
  game.users = { activeGM: { id: "gm" } };
  const map = { "Actor.me": me, "Actor.mate": mate, "Actor.c": sarge, "Actor.sq": squad };
  globalThis.fromUuidSync = u => map[u] ?? null;
  game.actors = [me, mate, sarge, squad];
  game.combat = { id: "cb", round: 1, combatant: null };
  game.socket = { emit: (ch, data) => emitted.push(data) };
  globalThis.ChatMessage = { create: async m => captured.chat.push(m), getSpeaker: () => ({}) };
});
afterEach(() => {
  globalThis.fromUuidSync = real.fromUuidSync; game.actors = real.actors; game.combat = real.combat;
  game.socket = real.socket; globalThis.ChatMessage = real.cm; game.users = real.users;
});

describe("Прикрытие: Реакция товарища, которым игрок не владеет", () => {
  it("игрок: Реакцию не пишет сам, а просит ГМа; Прикрытие засчитано", async () => {
    expect((await borrowCoverReaction(me))?.uuid).toBe("Actor.mate");
    expect(spent).toEqual([]);
    expect(emitted).toEqual([{ action: "coverReaction", actorUuid: "Actor.me", mateUuid: "Actor.mate", dodge: false }]);
    expect(captured.chat.at(-1).content).toMatch(/Прикрытие: <b>Actor\.mate<\/b> отдаёт свою Реакцию/);
  });

  it("свой товарищ — Реакция списывается сразу, без ГМа", async () => {
    mate.isOwner = true;
    await borrowCoverReaction(me);
    expect(spent).toEqual(["Actor.mate"]);
    expect(emitted).toEqual([]);
  });

  it("ГМ: списывает Реакцию товарища, если просящий владеет защищающимся и отбор совпал", async () => {
    await GM_HANDLERS.coverReaction({ actorUuid: "Actor.me", mateUuid: "Actor.mate" }, player);
    expect(spent).toEqual(["Actor.mate"]);
  });

  it("ГМ: отказ — просящий не владеет защищающимся; товарищ без Реакции — строка в чат", async () => {
    await applyRelayedCoverReaction({ actorUuid: "Actor.me", mateUuid: "Actor.mate" }, { id: "p2", isGM: false });
    expect(captured.chat).toEqual([]);
    mate.system.reactions.value = 0;
    await applyRelayedCoverReaction({ actorUuid: "Actor.me", mateUuid: "Actor.mate" }, player);
    expect(spent).toEqual([]);
    expect(captured.chat.at(-1).content).toMatch(/Прикрытие не состоялось: у Actor\.mate нет Реакции/);
  });

  it("ГМ: названный не из отряда — Реакцию отдаёт подходящий товарищ, в чате имя", async () => {
    await applyRelayedCoverReaction({ actorUuid: "Actor.me", mateUuid: "Actor.c" }, player);
    expect(spent).toEqual(["Actor.mate"]);
    expect(captured.chat.at(-1).content).toMatch(/вместо Actor\.c отдаёт <b>Actor\.mate<\/b>/);
  });

  it("ГМ смотрит другую сцену: токенов нет, верит названному товарищу, но не подставляет другого (приёмка #612)", async () => {
    me.getActiveTokens = mate.getActiveTokens = () => [];
    await applyRelayedCoverReaction({ actorUuid: "Actor.me", mateUuid: "Actor.mate" }, player);
    expect(spent).toEqual(["Actor.mate"]);
    spent.length = 0;
    await applyRelayedCoverReaction({ actorUuid: "Actor.me", mateUuid: "Actor.c" }, player);
    expect(spent).toEqual([]);
    expect(captured.chat.at(-1).content).toMatch(/Прикрытие не состоялось/);
  });

  it("нет ГМа в игре — товарища чужого игрока не берём; свой товарищ идёт первым", async () => {
    game.users = { activeGM: null };
    expect(await borrowCoverReaction(me)).toBeNull();
    expect(emitted).toEqual([]);
    game.users = { activeGM: { id: "gm" } };
    const own = doc("Actor.own", "character", { characteristics: { wp: { total: 30 } }, conditions: {}, reactions: { value: 1 } });
    squad.system.members.push({ id: "m3", uuid: "Actor.own" });
    const map = { "Actor.me": me, "Actor.mate": mate, "Actor.c": sarge, "Actor.sq": squad, "Actor.own": own };
    globalThis.fromUuidSync = u => map[u] ?? null;
    game.actors = [me, mate, own, sarge, squad];
    expect((await borrowCoverReaction(me))?.uuid).toBe("Actor.own");
    expect(spent).toEqual(["Actor.own"]);
    expect(emitted).toEqual([]);
  });
});
