// test/combat/damage-relay.test.mjs
//
// QA 19.12: игрок жал «Применить урон» по чужому NPC, и ничего не происходило —
// Foundry не пускает писать в чужого актора. Теперь игрок шлёт ГМу номер кнопки,
// а ГМ нажимает её на своей копии карточки.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, vi } from "vitest";

const applied = vi.hoisted(() => []);
vi.mock("../../module/combat/damage.mjs", () => ({
  applyDamageToActor: async (actor, data) => { applied.push([actor.uuid, data]); }
}));
const { applyCardDamage, applyCardDamageRelay } = await import("../../module/combat/damage-relay.mjs");

const player = { id: "p1", isGM: false }, stranger = { id: "p2", isGM: false };
const hero = { uuid: "Actor.hero", testUserPermission: u => u === player };
const npc = { uuid: "Actor.npc", name: "Демон", isOwner: false };
const npcToken = { document: { uuid: "Scene.s.Token.t" }, actor: npc };
let sent, warns, clicks, box, message;

const button = (attackerUuid = hero.uuid) => {
  box = { checked: false };
  const b = { dataset: { attackerUuid }, closest: () => ({ querySelector: () => box }) };
  b.click = () => clicks.push({ ...b.dataset });
  return b;
};

beforeEach(() => {
  applied.length = 0; sent = []; warns = []; clicks = [];
  const btns = [button(), button()];
  message = { id: "m1", author: { id: "gm" }, renderHTML: async () => ({ querySelectorAll: () => btns }) };
  globalThis.fromUuidSync = u => (u === hero.uuid ? hero : null);
  globalThis.ui = { notifications: { warn: t => warns.push(t), info: () => {} } };
  Object.assign(globalThis.game, { user: player, users: { activeGM: { id: "gm" } },
    messages: { get: id => (id === "m1" ? message : undefined) }, socket: { emit: (_, d) => sent.push(d) } });
});
const data = o => ({ rawDamage: 12, sourceMessageId: "m1", cardButton: 1, attackerUuid: hero.uuid, ...o });

describe("applyCardDamage: клиент", () => {
  it("игрок по чужому NPC — просьба ГМу с номером кнопки, сам не пишет", async () => {
    await applyCardDamage(npcToken, data({ shieldOutOfArc: true }));
    expect(applied).toEqual([]);
    expect(sent).toEqual([{ action: "cardDamage", messageId: "m1", button: 1, targetUuid: "Scene.s.Token.t", shieldOutOfArc: true }]);
  });

  it("свой актор и ГМ — пишут сами", async () => {
    await applyCardDamage({ ...npc, isOwner: true }, data());
    game.user = { id: "gm", isGM: true };
    await applyCardDamage(npcToken, data());
    expect(applied.map(([u]) => u)).toEqual(["Actor.npc", "Actor.npc"]);
    expect(sent).toEqual([]);
  });

  it("чужая атака или нет ГМа — понятное предупреждение, а не тишина", async () => {
    await applyCardDamage(npcToken, data({ attackerUuid: "Actor.other" }));
    game.users.activeGM = null;
    await applyCardDamage(npcToken, data());
    expect(warns).toHaveLength(2);
    expect(sent).toEqual([]);
  });
});

describe("applyCardDamageRelay: ГМ", () => {
  it("нажимает названную кнопку своей карточки по названной цели", async () => {
    expect(await applyCardDamageRelay({ messageId: "m1", button: 1, targetUuid: "Scene.s.Token.t", shieldOutOfArc: true }, player)).toBe(true);
    expect(clicks).toEqual([{ attackerUuid: hero.uuid, relayTarget: "Scene.s.Token.t" }]);
    expect(box.checked).toBe(true);
  });

  it("отказ: не владелец атакующего, нет карточки, нет такой кнопки", async () => {
    expect(await applyCardDamageRelay({ messageId: "m1", button: 0, targetUuid: "x" }, stranger)).toBe(false);
    expect(await applyCardDamageRelay({ messageId: "нет", button: 0, targetUuid: "x" }, player)).toBe(false);
    expect(await applyCardDamageRelay({ messageId: "m1", button: 9, targetUuid: "x" }, player)).toBe(false);
    expect(clicks).toEqual([]);
  });
});
