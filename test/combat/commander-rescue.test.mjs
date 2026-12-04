// test/combat/commander-rescue.test.mjs — командир поднимает бойца Запугиванием
// (core-14 п.9, Навык Intimidate): Успехов командира больше, чем Провалов
// бойца на тесте Страха или Подавления, — провал преодолён.
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { commanderRescueWins, commanderRescueFlag, rollCommanderRescue, performCommanderRescue, COMMANDER_RESCUE_FLAG }
  from "../../module/combat/commander-rescue.mjs";
import { commandersOf } from "../../module/combat/command-state.mjs";

const NS = "warhammer-dbc";
function actor(uuid, { intimidate = 50, owner = true } = {}) {
  const flags = {};
  const a = { uuid, id: uuid.split(".").pop(), name: uuid, type: "character", isOwner: owner,
    system: { conditions: { pinned: true }, skills: { intimidate: { total: intimidate } } },
    getFlag: (_n, k) => flags[k], setFlag: async (_n, k, v) => { flags[k] = v; },
    update: async d => { for (const [k, v] of Object.entries(d)) if (k === "system.conditions.pinned") a.system.conditions.pinned = v; } };
  return a;
}
let msgN = 0;
function message(flag, author = { isGM: true }) {
  const flags = { [COMMANDER_RESCUE_FLAG]: flag };
  return { id: `Msg${String(++msgN).padStart(13, "0")}`, isOwner: true, author, getFlag: (_n, k) => flags[k], setFlag: async (_n, k, v) => { flags[k] = v; } };
}

let prev;
let boss, grunt, squad;
beforeEach(() => {
  resetCaptured();
  boss = actor("Actor.boss", { intimidate: 60 });
  grunt = actor("Actor.grunt");
  squad = { uuid: "Actor.sq", type: "squad", name: "Отряд",
    system: { members: [{ uuid: "Actor.grunt" }, { uuid: "Actor.boss" }], posts: { commander: { uuid: "Actor.boss" }, leader: {} } } };
  const docs = { "Actor.boss": boss, "Actor.grunt": grunt, "Actor.sq": squad };
  prev = { actors: globalThis.game.actors, messages: globalThis.game.messages, fromUuid: globalThis.fromUuid, sync: globalThis.fromUuidSync };
  globalThis.game.actors = [squad, boss, grunt];
  globalThis.fromUuid = async u => docs[u] ?? null;
  globalThis.fromUuidSync = u => docs[u] ?? null;
});
afterEach(() => {
  globalThis.game.actors = prev.actors; globalThis.game.messages = prev.messages;
  globalThis.fromUuid = prev.fromUuid; globalThis.fromUuidSync = prev.sync;
});

describe("командир бойца", () => {
  it("командир Отряда — командир бойца; сам себе — нет", () => {
    expect(commandersOf(grunt).map(a => a.uuid)).toEqual(["Actor.boss"]);
    expect(commandersOf(boss)).toEqual([]);
  });
  it("без командира кнопки нет", () => {
    expect(commanderRescueFlag(actor("Actor.lone"), { dof: 2, kind: "fear" })).toBeNull();
  });
  it("нужно строго больше Успехов, чем Провалов", () => {
    expect(commanderRescueWins(3, 2)).toBe(true);
    expect(commanderRescueWins(2, 2)).toBe(false);
  });
});

describe("Подавление: командир поднимает бойца", () => {
  it("3 Успеха против 2 Провалов — «Подавлен» снят; повторно с той же карточки нельзя", async () => {
    const msg = message(commanderRescueFlag(grunt, { dof: 2, kind: "suppression" }));
    globalThis.game.messages = { get: id => (id === msg.id ? msg : null) };
    captured.nextRoll = 35;                  // 35 против 60 — 3 Успеха
    expect(await rollCommanderRescue(msg)).toBe(true);
    expect(grunt.system.conditions.pinned).toBe(false);
    grunt.system.conditions.pinned = true;
    expect(await rollCommanderRescue(msg)).toBe(false);
    expect(grunt.system.conditions.pinned).toBe(true);
  });
  it("Залёг с этой же карточки — «Повален» тоже снят", async () => {
    const msg = message(commanderRescueFlag(grunt, { dof: 1, kind: "suppression" }));
    globalThis.game.messages = { get: () => msg };
    grunt.system.conditions.prone = true;
    await grunt.setFlag("warhammer-dbc", "suppressionProneFrom", msg.id);
    const upd = grunt.update;
    let patch = null;
    grunt.update = async d => { patch = d; return upd(d); };
    captured.nextRoll = 25;
    await rollCommanderRescue(msg);
    expect(patch["system.conditions.prone"]).toBe(false);
  });
  it("2 Успеха против 2 Провалов — провал остаётся", async () => {
    const msg = message(commanderRescueFlag(grunt, { dof: 2, kind: "suppression" }));
    globalThis.game.messages = { get: () => msg };
    captured.nextRoll = 45;                  // 45 против 60 — 2 Успеха
    await rollCommanderRescue(msg);
    expect(grunt.system.conditions.pinned).toBe(true);
  });
  // Ревью core-14: карточку с любыми флагами может создать любой игрок, а откат
  // ГМ выполняет своими правами — верим только карточке ГМа или владельца бойца.
  it("поддельная карточка (автор — не ГМ и не владелец бойца) отклоняется на ГМе", async () => {
    const forged = message({ actorUuid: "Actor.grunt", dof: 1, kind: "suppression" }, { isGM: false });
    grunt.testUserPermission = () => false;
    globalThis.game.messages = { get: () => forged };
    expect(await performCommanderRescue(grunt, { messageId: forged.id }, boss)).toBeNull();
    expect(grunt.system.conditions.pinned).toBe(true);
  });
  it("инициатор не командир бойца — отклоняется", async () => {
    const msg = message({ actorUuid: "Actor.grunt", dof: 1, kind: "suppression" });
    globalThis.game.messages = { get: () => msg };
    expect(await performCommanderRescue(grunt, { messageId: msg.id }, actor("Actor.stranger"))).toBeNull();
    expect(grunt.system.conditions.pinned).toBe(true);
  });
  it("последствия уже сняты переброшенной карточкой — отказ", async () => {
    const msg = message({ actorUuid: "Actor.grunt", dof: 1, kind: "suppression" });
    await msg.setFlag("warhammer-dbc", "failUndoSettled", true);
    globalThis.game.messages = { get: () => msg };
    expect(await performCommanderRescue(grunt, { messageId: msg.id }, boss)).toBeNull();
  });
  it("чужой командир (не владелец) нажать не может", async () => {
    boss.isOwner = false;
    const msg = message(commanderRescueFlag(grunt, { dof: 1, kind: "suppression" }));
    expect(await rollCommanderRescue(msg)).toBe(false);
  });
});
