// Аудит 25.12, порция 2 (средние): приёмы, писавшие в чужих акторов с клиента игрока, обрывались
// на отказе Foundry посередине — своя цена уже взята, цель не тронута. Теперь такой приём целиком
// исполняет ГМ (combat/gm-run.mjs), а тушение товарища и «Забрать с разгрузки» идут узкими видами записи.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { handOffToGM, applyGMRun, GM_RUN_ACTION, GM_RUN_NAMES } from "../../module/combat/gm-run.mjs";
import { checkTargetWrite, TARGET_WRITE_ACTION } from "../../module/combat/gm-relay.mjs";
import { useBreathOfLife } from "../../module/apps/breath-of-life.mjs";
import { extinguishBurning } from "../../module/combat/extinguish.mjs";

const BREATH = { id: "breath1", type: "mutation", name: "Breath of Life / Дыхание Жизни", system: {}, flags: {} };
const actor = (uuid, extra = {}) => {
  const a = { uuid, name: uuid, flags: {}, items: [], updates: [], system: { wounds: { value: 10, max: 10 }, conditions: {} }, ...extra };
  a.items.get = id => a.items.find(i => i.id === id);
  a.getFlag = (_s, k) => a.flags[k];
  a.update = async d => {
    if (a.isOwner === false && !globalThis.game.user?.isGM) throw new Error("lacks permission to update Actor");
    a.updates.push(d);
  };
  return a;
};

describe("приём целиком у МИ", () => {
  let prev; const emitted = [];
  beforeEach(() => {
    resetCaptured(); emitted.length = 0;
    prev = { socket: globalThis.game.socket, users: globalThis.game.users, user: globalThis.game.user, fromUuid: globalThis.fromUuid };
    globalThis.game.socket = { emit: (_c, p) => emitted.push(p) };
    globalThis.game.users = { activeGM: { id: "gm" } };
    globalThis.game.user = { id: "u1", isGM: false };
  });
  afterEach(() => { Object.assign(globalThis.game, { socket: prev.socket, users: prev.users, user: prev.user }); globalThis.fromUuid = prev.fromUuid; });

  it("приём, которого у инициатора нет, МИ не исполняет: паразит, Раковое Исцеление, Чистота Битвы", async () => {
    const me = actor("Actor.me", { testUserPermission: () => true });
    const boss = actor("Actor.boss", { isOwner: false });
    const token = { uuid: "Scene.s.Token.t", actor: me };
    globalThis.game.user = { id: "gm", isGM: true };
    globalThis.fromUuid = async u => ({ "Actor.me": me, "Actor.boss": boss, "Scene.s.Token.t": token }[u] ?? null);
    for (const [name, params] of [["parasiticContact", { targetUuid: boss.uuid }], ["cancerousHealing", { targetUuid: boss.uuid }],
      ["purityOfBattle", { tokenUuid: token.uuid, radius: 100 }]])
      await applyGMRun({ name, initiatorUuid: me.uuid, params }, { id: "u1", isGM: false });
    expect(boss.updates).toEqual([]);
    expect(captured.chat).toHaveLength(0);
  });

  it("свои цели и МИ — приём идёт здесь; чужая цель — уходит МИ; МИ нет — предупреждение", () => {
    const me = actor("Actor.me"), foe = actor("Actor.foe", { isOwner: false });
    expect(handOffToGM(me, "breathOfLife", {}, [me])).toBe(false);
    expect(handOffToGM(me, "breathOfLife", { itemId: "x" }, [foe])).toBe(true);
    expect(emitted).toEqual([{ action: GM_RUN_ACTION, name: "breathOfLife", initiatorUuid: "Actor.me", params: { itemId: "x" } }]);
    globalThis.game.users = { activeGM: null };
    expect(handOffToGM(me, "breathOfLife", {}, [foe])).toBe(true);
    expect(captured.warnings.at(-1)).toContain("МИ нет");
    globalThis.game.user = { id: "gm", isGM: true };
    expect(handOffToGM(me, "breathOfLife", {}, [foe])).toBe(false);
  });

  it("Дыхание Жизни на чужой труп: у игрока ничего не тратится, просьба уходит МИ", async () => {
    const me = actor("Actor.me", { items: [BREATH] }), corpse = actor("Actor.corpse", { isOwner: false });
    await useBreathOfLife(me, BREATH, { target: corpse });
    expect(me.updates).toEqual([]);
    expect(emitted).toEqual([{ action: GM_RUN_ACTION, name: "breathOfLife", initiatorUuid: "Actor.me", params: { itemId: "breath1", targetUuid: "Actor.corpse" } }]);
  });

  it("МИ исполняет приём только за владельца инициатора и только из списка", async () => {
    globalThis.game.user = { id: "gm", isGM: true };
    const owner = { id: "u1" }, stranger = { id: "u2" };
    const me = actor("Actor.me", { items: [BREATH], testUserPermission: u => u === owner });
    const corpse = actor("Actor.corpse", { system: { wounds: { value: -5, max: 10, critical: 3 }, conditions: {} } });
    globalThis.fromUuid = async uuid => ({ "Actor.me": me, "Actor.corpse": corpse })[uuid] ?? null;
    const data = { name: "breathOfLife", initiatorUuid: "Actor.me", params: { itemId: "breath1", targetUuid: "Actor.corpse" } };
    expect(await applyGMRun({ ...data, name: "toString" }, owner)).toBe(false);
    expect(await applyGMRun(data, stranger)).toBe(false);
    expect(corpse.updates).toEqual([]);
    expect(await applyGMRun(data, owner)).toBe(true);
    expect(corpse.updates.length).toBeGreaterThan(0);
    expect(me.updates.length).toBe(1);   // свои Раны и метка «истрачено» — тоже у ГМа
    expect(GM_RUN_NAMES).toContain("purityOfBattle");
  });

  it("Потушить чужого: без МИ ОД не тратятся; МИ снимает Горение только у горящей цели", async () => {
    globalThis.game.users = { activeGM: null };
    const me = actor("Actor.me"), friend = actor("Actor.friend", { isOwner: false, system: { conditions: { burning: true } } });
    expect(await extinguishBurning(me, friend, { skipContact: true })).toBeNull();
    expect(captured.warnings.at(-1)).toContain("МИ нет");
    const ctx = { initiatorOwned: true, initiator: me };
    expect(checkTargetWrite({ kind: "putOut", prone: false }, { ...ctx, target: friend }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "putOut", prone: false }, { ...ctx, target: actor("Actor.cold") }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "putOut", prone: true }, { ...ctx, target: friend }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "rigSteal", itemId: "i1" }, { ...ctx, target: friend }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "rigSteal", itemId: "i1", extra: 1 }, { ...ctx, target: friend }).ok).toBe(false);
    expect(TARGET_WRITE_ACTION).toBe("targetActorWrite");
  });
});
