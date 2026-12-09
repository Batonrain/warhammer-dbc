// test/combat/kataphatic-hymn.test.mjs
//
// Пачка Ж, Kataphatic Hymn (core стр. 384): «раз в начале Хода ... продлить один
// из активированных им в прошлый Ход Императивов на ещё 1 Ход, потратив его цену
// +2; уже продлённый — ещё +2 за каждое продление».

import "../support/foundry-stub.mjs";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { kataphaticCost, IMPERATIVE_EXT_FLAG } from "../../module/rules/imperative.mjs";
import { extendableImperatives, kataphaticHymn } from "../../module/combat/kataphatic-hymn.mjs";
import { ELITE_SCRIPT_API } from "../../module/combat/elite-api/index.mjs";

const NS = "warhammer-dbc";
function carrier(casterId, expireRound, { source = "Item.prot", ext = 0 } = {}) {
  const item = { name: "Императив: Императив Защитника", isOwner: true,
    flags: { [NS]: { imperativeCarrier: true, imperativeCasterId: casterId, imperativeExpireRound: expireRound,
      imperativeSourceUuid: source, [IMPERATIVE_EXT_FLAG]: ext } },
    update: async d => { for (const [k, v] of Object.entries(d)) item.flags[NS][k.split(".").pop()] = v; } };
  return item;
}
const unit = (id, items) => ({ id, name: id, items });
const HYMN = { name: "Kataphatic Hymn / Катафатический Гимн" };

let realCombat, realFromUuid;
beforeEach(() => {
  resetCaptured();
  realCombat = game.combat; realFromUuid = globalThis.fromUuid;
  globalThis.fromUuid = async u => (u === "Item.prot" ? { system: { cognitionCost: 2 } } : null);
});
afterEach(() => { game.combat = realCombat; globalThis.fromUuid = realFromUuid; });

describe("цена", () => {
  it("цена Императива +2, +2 за каждое прежнее продление", () => {
    expect(kataphaticCost(2, 0)).toBe(4);
    expect(kataphaticCost(2, 2)).toBe(8);
    expect(kataphaticCost(undefined)).toBe(2);
  });
});

describe("что можно продлить", () => {
  it("только свои Императивы, истекающие в этом Раунде; по источнику", () => {
    const a = unit("A", [carrier("tp", 3)]), b = unit("B", [carrier("tp", 3, { ext: 1 })]);
    const old = unit("C", [carrier("tp", 4)]), foreign = unit("D", [carrier("other", 3)]);
    const list = extendableImperatives({ id: "tp" }, { round: 3 }, [a, b, old, foreign]);
    expect(list).toHaveLength(1);
    expect(list[0].carriers.map(c => c.actor.id)).toEqual(["A", "B"]);
    expect(list[0].extensions).toBe(1);
  });
});

describe("кнопка Гимна", () => {
  it("платит ⚙ и продлевает все носители; второй раз в Ход нельзя", async () => {
    const a = unit("A", [carrier("tp", 3)]);
    const flags = {};
    const priest = { id: "tp", name: "Жрец", items: [HYMN], system: { cognition: { value: 10 } },
      getFlag: (_ns, k) => flags[k], setFlag: async (_ns, k, v) => { flags[k] = v; },
      update: async d => { priest.system.cognition.value = d["system.cognition.value"]; } };
    game.combat = { started: true, round: 3, combatants: [{ actor: a }, { actor: priest }] };
    expect(typeof ELITE_SCRIPT_API.kataphaticHymn).toBe("function");
    await kataphaticHymn(priest);
    expect(priest.system.cognition.value).toBe(6);
    expect(a.items[0].flags[NS].imperativeExpireRound).toBe(4);
    expect(a.items[0].flags[NS][IMPERATIVE_EXT_FLAG]).toBe(1);
    // Второй раз в тот же Ход — даже если есть что продлевать — нельзя.
    a.items[0].flags[NS].imperativeExpireRound = 3;
    await kataphaticHymn(priest);
    expect(priest.system.cognition.value).toBe(6);
    expect(a.items[0].flags[NS].imperativeExpireRound).toBe(3);
  });
});

// Возврат QA (01.12): у игрока Гимн списывал ⚙, а Императив на чужом союзнике не продлевал —
// нет прав на лист. Продление чужому идёт ГМу сокетом (combat/imperative-write.mjs).
describe("Гимн у игрока: чужой союзник продлевается через ГМа", () => {
  let realUser, realUsers, realSocket, emitted;
  beforeEach(() => {
    realUser = game.user; realUsers = game.users; realSocket = game.socket; emitted = [];
    game.user = { id: "u1", isGM: false };
    game.socket = { emit: (_ch, data) => emitted.push(data) };
  });
  afterEach(() => { game.user = realUser; game.users = realUsers; game.socket = realSocket; });

  function setup() {
    const ally = { ...unit("A", [carrier("tp", 3)]), uuid: "Actor.A", isOwner: false };
    const flags = {};
    const priest = { id: "tp", uuid: "Actor.tp", name: "Жрец", items: [HYMN], system: { cognition: { value: 10 } },
      getFlag: (_ns, k) => flags[k], setFlag: async (_ns, k, v) => { flags[k] = v; },
      update: async d => { priest.system.cognition.value = d["system.cognition.value"]; } };
    game.combat = { started: true, round: 3, combatants: [{ actor: ally }, { actor: priest }] };
    return { ally, priest };
  }

  it("Мастер в игре: ⚙ списана, ГМу ушла узкая операция продления", async () => {
    game.users = { activeGM: { id: "gm" } };
    const { ally, priest } = setup();
    await kataphaticHymn(priest);
    expect(priest.system.cognition.value).toBe(6);
    expect(emitted).toEqual([{ action: "targetActorWrite", userId: "u1", initiatorUuid: "Actor.tp", targetUuid: "Actor.A",
      op: { kind: "imperativeExtend", sourceUuid: "Item.prot", extensions: 1 } }]);
    // Сам игрок в чужой лист не пишет.
    expect(ally.items[0].flags[NS].imperativeExpireRound).toBe(3);
  });

  it("Мастера нет: ⚙ не списывается, Ход Гимна не тратится", async () => {
    game.users = { activeGM: null };
    const { priest } = setup();
    await kataphaticHymn(priest);
    expect(priest.system.cognition.value).toBe(10);
    expect(emitted).toEqual([]);
  });
});

describe("сторона ГМа: imperativeExtend / imperativeApply", () => {
  it("форма операции: только uuid чуда и число продлений", async () => {
    const { checkTargetWrite } = await import("../../module/combat/gm-relay.mjs");
    const own = { initiatorOwned: true };
    expect(checkTargetWrite({ kind: "imperativeExtend", sourceUuid: "Item.x", extensions: 1 }, own).ok).toBe(true);
    expect(checkTargetWrite({ kind: "imperativeExtend", sourceUuid: "Item.x", extensions: 0 }, own).ok).toBe(false);
    expect(checkTargetWrite({ kind: "imperativeExtend", sourceUuid: "Item.x", extensions: 1, expire: 9 }, own).ok).toBe(false);
    expect(checkTargetWrite({ kind: "imperativeExtend", sourceUuid: "", extensions: 1 }, own).ok).toBe(false);
    expect(checkTargetWrite({ kind: "imperativeApply", sourceUuid: "Item.x" }, own).ok).toBe(true);
    expect(checkTargetWrite({ kind: "imperativeApply", sourceUuid: "Item.x", evasionBonus: 30 }, own).ok).toBe(true);
    expect(checkTargetWrite({ kind: "imperativeApply", sourceUuid: "Item.x", evasionBonus: 500 }, own).ok).toBe(false);
    expect(checkTargetWrite({ kind: "imperativeApply", sourceUuid: "Item.x", bonuses: {} }, own).ok).toBe(false);
    expect(checkTargetWrite({ kind: "imperativeApply", sourceUuid: "Item.x" }, { initiatorOwned: false }).ok).toBe(false);
  });

  it("продлевает только Императив этого жреца и этого чуда, истекающий в текущем Раунде", async () => {
    const { performImperativeWrite } = await import("../../module/combat/imperative-write.mjs");
    game.combat = { round: 3 };
    const TP = { id: "tp", uuid: "Actor.tp", items: [HYMN] };
    const op = { kind: "imperativeExtend", sourceUuid: "Item.prot", extensions: 1 };
    const ok = unit("A", [carrier("tp", 3)]);
    expect(await performImperativeWrite(ok, op, TP)).toBe(true);
    expect(ok.items[0].flags[NS].imperativeExpireRound).toBe(4);
    expect(ok.items[0].flags[NS][IMPERATIVE_EXT_FLAG]).toBe(1);
    // Уже продлённый в этом Раунде (срок 4) — второй раз нельзя.
    expect(await performImperativeWrite(ok, op, TP)).toBe(false);
    expect(ok.items[0].flags[NS].imperativeExpireRound).toBe(4);
    const foreign = unit("B", [carrier("other", 3)]);
    expect(await performImperativeWrite(foreign, op, TP)).toBe(false);
    const otherSource = unit("C", [carrier("tp", 3, { source: "Item.else" })]);
    expect(await performImperativeWrite(otherSource, op, TP)).toBe(false);
    expect(otherSource.items[0].flags[NS].imperativeExpireRound).toBe(3);
    // Без самого Гимна у инициатора (подделка сокета) — отказ.
    const noHymn = unit("D", [carrier("tp", 3)]);
    expect(await performImperativeWrite(noHymn, op, { id: "tp", uuid: "Actor.tp", items: [] })).toBe(false);
  });

  it("раунд берётся из боя цели, а не из боя, открытого у ГМа в трекере", async () => {
    const { performImperativeWrite, combatOf } = await import("../../module/combat/imperative-write.mjs");
    const ally = { ...unit("A", [carrier("tp", 3)]), uuid: "Actor.A" };
    const ours = { started: true, round: 3, combatants: [{ actor: ally }] };
    const viewed = { started: true, round: 9, combatants: [] };
    expect(combatOf([ally], [viewed, ours], viewed)).toBe(ours);
    const realCombats = game.combats;
    game.combats = [viewed, ours]; game.combat = viewed;
    try {
      expect(await performImperativeWrite(ally, { kind: "imperativeExtend", sourceUuid: "Item.prot", extensions: 1 },
        { id: "tp", uuid: "Actor.tp", items: [HYMN] })).toBe(true);
      expect(ally.items[0].flags[NS].imperativeExpireRound).toBe(4);
    } finally { game.combats = realCombats; }
  });

  it("наложение: чудо обязано лежать у инициатора, бонусы собирает ГМ", async () => {
    const { performImperativeWrite } = await import("../../module/combat/imperative-write.mjs");
    const created = [];
    const target = { name: "Союзник", items: [], createEmbeddedDocuments: async (_t, docs) => { created.push(...docs); return docs; },
      deleteEmbeddedDocuments: async () => {} };
    const miracle = { uuid: "Actor.tp.Item.m", name: "Evasion Imperative / Императив Избегания", parent: { uuid: "Actor.tp" }, flags: {} };
    globalThis.fromUuid = async u => (u === miracle.uuid ? miracle : null);
    game.combat = { round: 2 };
    expect(await performImperativeWrite(target, { kind: "imperativeApply", sourceUuid: miracle.uuid, evasionBonus: 30 }, { id: "x", uuid: "Actor.x" })).toBe(false);
    expect(created).toHaveLength(0);
    await performImperativeWrite(target, { kind: "imperativeApply", sourceUuid: miracle.uuid, evasionBonus: 30 }, { id: "tp", uuid: "Actor.tp" });
    expect(created).toHaveLength(1);
    const f = created[0].flags[NS];
    expect(f.imperativeCasterId).toBe("tp");
    expect(f.imperativeExpireRound).toBe(3);
    expect(f.imperativeBonuses).toMatchObject({ evasionBonus: 30, evasionRecoilBonus: -20 });
  });
});

describe("наложение Императива игроком на чужого союзника", () => {
  it("уходит ГМу ссылкой на чудо и выбранным бонусом; в чужой лист игрок не пишет", async () => {
    const { imposeImperative } = await import("../../module/combat/imperative-write.mjs");
    const realUser = game.user, realUsers = game.users, realSocket = game.socket;
    const emitted = [];
    game.user = { id: "u1", isGM: false }; game.users = { activeGM: { id: "gm" } };
    game.socket = { emit: (_ch, d) => emitted.push(d) };
    try {
      const ally = { uuid: "Actor.A", name: "Союзник", isOwner: false, items: [],
        createEmbeddedDocuments: async () => { throw new Error("нет прав"); } };
      const sent = await imposeImperative(ally, { item: { uuid: "Actor.tp.Item.m" }, caster: { uuid: "Actor.tp" }, evasionBonus: 25.7 });
      expect(sent).toBe(true);
      expect(emitted[0].op).toEqual({ kind: "imperativeApply", sourceUuid: "Actor.tp.Item.m", evasionBonus: 25 });
    } finally { game.user = realUser; game.users = realUsers; game.socket = realSocket; }
  });
});
