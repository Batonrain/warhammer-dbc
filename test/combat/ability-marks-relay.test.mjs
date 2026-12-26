// Аудит 25.12, порция 2: игрок ставил метки приёмов (Финт, Аватар Резни, Блистательные Одеяния,
// Проклятая Метка) прямо в чужого актора — Foundry отказывал, приём обрывался посередине
// (у Аватара уже списав Очко Бесчестия). Теперь метку пишет ГМ, своя цена — после записи в цель.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { checkTargetWrite, performTargetWrite, TARGET_WRITE_ACTION } from "../../module/combat/gm-relay.mjs";
import { resolveFeintSuccess } from "../../module/combat/feint-press.mjs";
import { applyAvatarOfSlaughter } from "../../module/combat/avatar-of-slaughter.mjs";

const NS = "warhammer-dbc";
const actor = (uuid, extra = {}) => {
  const a = { uuid, name: uuid, flags: {}, items: [], system: { fate: { value: 1 }, characteristics: { wp: { total: 0 } } }, updates: [], ...extra };
  a.getFlag = (_s, k) => a.flags[k];
  a.setFlag = async (_s, k, v) => {
    if (a.isOwner === false && !globalThis.game.user?.isGM) throw new Error("lacks permission to update Actor");
    a.flags[k] = v;
  };
  a.unsetFlag = async (_s, k) => { delete a.flags[k]; };
  a.update = async d => { a.updates.push(d); };
  return a;
};
const AVATAR = { type: "trait", name: "Avatar of Slaughter / Аватар Резни", system: {}, flags: {} };

describe("метки приёмов через МИ", () => {
  let prev; const emitted = [];
  beforeEach(() => {
    resetCaptured(); emitted.length = 0;
    prev = { socket: globalThis.game.socket, users: globalThis.game.users, user: globalThis.game.user };
    globalThis.game.socket = { emit: (_c, p) => emitted.push(p) };
    globalThis.game.users = { activeGM: { id: "gm" } };
    globalThis.game.user = { id: "u1", isGM: false };
  });
  afterEach(() => { Object.assign(globalThis.game, prev); });

  it("Финт по чужой цели: просьба МИ и обратный указатель у себя, без исключения прав", async () => {
    const me = actor("Actor.me"), foe = actor("Actor.foe", { isOwner: false });
    await resolveFeintSuccess(me, { target: foe });
    expect(emitted).toEqual([{ action: TARGET_WRITE_ACTION, initiatorUuid: "Actor.me", targetUuid: "Actor.foe", op: { kind: "abilityMark", mark: "feint" } }]);
    expect(me.flags.feintTargetUuid).toBe("Actor.foe");
  });

  it("Аватар Резни без МИ в игре: Очко Бесчестия и применение за бой целы", async () => {
    globalThis.game.users = { activeGM: null };
    const me = actor("Actor.me", { items: [AVATAR] }), foe = actor("Actor.foe", { isOwner: false });
    captured.nextRoll = 99;   // цель проваливает W−10
    await applyAvatarOfSlaughter(me, foe);
    expect(me.updates).toEqual([]);
    expect(Object.keys(me.flags).filter(k => k.startsWith("usageLimits."))).toEqual([]);
  });

  it("МИ принимает только известную метку и только с приёмом у инициатора", () => {
    const ctx = i => ({ initiatorOwned: true, initiator: i });
    expect(checkTargetWrite({ kind: "abilityMark", mark: "feint" }, ctx(actor("A"))).ok).toBe(true);
    expect(checkTargetWrite({ kind: "abilityMark", mark: "avatar" }, ctx(actor("A"))).ok).toBe(false);
    expect(checkTargetWrite({ kind: "abilityMark", mark: "avatar" }, ctx(actor("A", { items: [AVATAR] }))).ok).toBe(true);
    expect(checkTargetWrite({ kind: "abilityMark", mark: "toString" }, ctx(actor("A"))).ok).toBe(false);
    expect(checkTargetWrite({ kind: "abilityMark", mark: "feint", value: 1 }, ctx(actor("A"))).ok).toBe(false);
  });

  it("МИ собирает содержимое метки сам, из инициатора", async () => {
    const me = actor("Actor.me"), foe = actor("Actor.foe");
    await performTargetWrite(foe, { kind: "abilityMark", mark: "feint" }, me);
    await performTargetWrite(foe, { kind: "abilityMark", mark: "raiment" }, me);
    expect(foe.flags.feintNoEvade).toEqual({ byUuid: "Actor.me", byName: "Actor.me" });
    expect(foe.flags.seesOnlyCaster).toEqual({ casterUuid: "Actor.me" });
    expect(NS).toBe("warhammer-dbc");
  });
});
