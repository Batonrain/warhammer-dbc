// test/combat/squad-write-relay.test.mjs
//
// QA 27.12 (фидбек п. 4, прогон 3): лист Отряда у игрока пишет в бойцов, которыми владеет другой игрок.
// Сплотить падало «lacks permission» (и даже −5 Слаженности не применялось), «Особая Тактика» молча обходила
// чужих бойцов, Чумной Пастырь падал так же. Теперь такую запись делает ГМ (сокет squadWrite →
// applySquadWriteRelay): владение Отрядом, принадлежность бойца и расчёт — у ГМа; без ГМа — строка в чат.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import "../support/foundry-stub.mjs";
import { resetCaptured, captured } from "../support/foundry-stub.mjs";
import * as CS from "../../module/combat/command-state.mjs";
import { GM_HANDLERS } from "../../module/socket-handlers.mjs";

function doc(uuid, type, system, extra = {}) {
  const flags = {};
  const d = {
    uuid, type, name: uuid, isOwner: true, items: [], system, flags, updates: [], created: [], deleted: [],
    getFlag: (_ns, k) => flags[k], async setFlag(_ns, k, v) { flags[k] = v; }, async unsetFlag(_ns, k) { delete flags[k]; },
    async update(u) { this.updates.push(u); },
    async createEmbeddedDocuments(_t, data) { this.created.push(...data); },
    async deleteEmbeddedDocuments(_t, ids) { this.deleted.push(...ids); },
    testUserPermission: () => true, ...extra
  };
  return d;
}

let own, foreign, sarge, squad, emitted, real;
const player = { id: "p1", isGM: false };
const TALENT = { name: "Bayonet Charge", toObject: () => ({ _id: "x", name: "Bayonet Charge", type: "talent", flags: {} }) };

beforeEach(() => {
  resetCaptured(); emitted = [];
  own = doc("Actor.own", "character", { characteristics: { wp: { total: 30 } }, conditions: {}, patronGod: "nurgle", wounds: {} });
  foreign = doc("Actor.foe", "character", { characteristics: { wp: { total: 30 } }, conditions: {}, patronGod: "nurgle", wounds: {},
    reactions: { value: 1 } }, { isOwner: false, testUserPermission: () => false });
  sarge = doc("Actor.c", "character", { characteristics: { wp: { total: 50 }, fel: { bonus: 4 } }, conditions: {},
    command: { presence: {}, shortCommand: {}, detailCommand: {} } });
  squad = doc("Actor.sq", "squad", {
    posts: { commander: { uuid: "Actor.c" }, leader: { uuid: "Actor.foe" } },
    members: [{ id: "m1", uuid: "Actor.own" }, { id: "m2", uuid: "Actor.foe" }],
    presence: { active: false }, shortCommand: { active: false },
    detailCommand: { active: true, picks: ["tactics"], tactic: CS.TACTIC_TALENTS[0].key }
  }, { testUserPermission: u => u === player });
  real = { fromUuidSync: globalThis.fromUuidSync, fromUuid: globalThis.fromUuid, actors: game.actors, combat: game.combat,
    socket: game.socket, cm: globalThis.ChatMessage, users: game.users };
  const map = { "Actor.own": own, "Actor.foe": foreign, "Actor.c": sarge, "Actor.sq": squad };
  globalThis.fromUuidSync = u => map[u] ?? null;
  globalThis.fromUuid = async () => TALENT;
  game.actors = [own, foreign, sarge, squad];
  game.combat = null;
  game.socket = { emit: (ch, data) => emitted.push(data) };
  game.users = { activeGM: { id: "gm" } };
  globalThis.ChatMessage = { create: async m => captured.chat.push(m), getSpeaker: () => ({}) };
});
afterEach(() => {
  Object.assign(globalThis, { fromUuidSync: real.fromUuidSync, fromUuid: real.fromUuid, ChatMessage: real.cm });
  Object.assign(game, { actors: real.actors, combat: real.combat, socket: real.socket, users: real.users });
});

describe("Особая Тактика: бойцу другого игрока Талант выдаёт ГМ", () => {
  it("игрок: своему — сам, чужому — просьба ГМу; ГМ выдаёт только названным", async () => {
    const key = CS.TACTIC_TALENTS[0].key;
    const given = await CS.grantTacticTalent(squad, key);
    expect(own.created).toHaveLength(1);
    expect(foreign.created).toHaveLength(0);
    expect(emitted).toEqual([{ action: "squadWrite", op: "tacticGrant", sourceUuid: "Actor.sq", key, memberUuids: ["Actor.foe"] }]);
    expect(given).toEqual(["Actor.own", "Actor.foe"]);
    foreign.isOwner = true;   // у ГМа он владелец
    await GM_HANDLERS.squadWrite(emitted[0], player);
    expect(foreign.created).toHaveLength(1);
    expect(own.created).toHaveLength(1);
  });

  it("снять Тактику: чужому — через ГМа", async () => {
    foreign.items = [{ id: "t1", flags: { "warhammer-dbc": { commandTactic: { source: "Actor.sq" } } } }];
    await CS.removeTacticGrants("Actor.sq");
    expect(emitted).toEqual([{ action: "squadWrite", op: "tacticRemove", sourceUuid: "Actor.sq", memberUuids: ["Actor.foe"] }]);
    foreign.isOwner = true;
    await GM_HANDLERS.squadWrite(emitted[0], player);
    expect(foreign.deleted).toEqual(["t1"]);
  });

  it("нет ГМа в игре — строка в чат, а не молчание", async () => {
    game.users = { activeGM: null };
    const given = await CS.grantTacticTalent(squad, CS.TACTIC_TALENTS[0].key);
    expect(given).toEqual(["Actor.own"]);
    expect(emitted).toEqual([]);
    expect(captured.chat.at(-1).content).toMatch(/Actor\.foe: бойцом владеет другой игрок, а МИ нет в игре/);
  });
});

describe("Сплотить и Чумной Пастырь у ГМа", () => {
  it("Сплотить: ГМ списывает Реакцию Лидера; не Лидер / не владелец Отряда — отказ", async () => {
    const warns = [];
    const orig = console.warn;
    console.warn = m => warns.push(String(m));
    try {
      await CS.applySquadWriteRelay({ op: "rally", sourceUuid: "Actor.sq", memberUuid: "Actor.own" }, player);
      await CS.applySquadWriteRelay({ op: "rally", sourceUuid: "Actor.sq", memberUuid: "Actor.foe" }, { id: "p2", isGM: false });
      await CS.applySquadWriteRelay({ op: "rally", sourceUuid: "Actor.sq", memberUuid: "Actor.foe" }, player);
    } finally { console.warn = orig; }
    expect(warns).toHaveLength(2);
    expect(warns[0]).toMatch(/не Лидер этого Отряда/);
    expect(warns[1]).toMatch(/не владеет Отрядом/);
  });

  it("лист Отряда: Сплотить чужим Лидером — через ГМа", () => {
    const src = fs.readFileSync(new URL("../../module/sheets/squad-sheet.mjs", import.meta.url), "utf8");
    expect(src).toMatch(/relaySquadWrite\(this\.actor, "rally", \{ memberUuid: leaderDoc\.uuid \}/);
  });

  it("Чумной Пастырь: чужому бойцу — через ГМа, ГМ пересчитывает сам", async () => {
    sarge.items = [{ type: "mutation", name: "Plague Shepherd / Чумной Пастырь", system: {} }];
    expect(await CS.applyPlagueShepherdTo(squad, foreign, 3, "Actor.c")).toBe(true);
    expect(foreign.updates).toEqual([]);
    expect(emitted).toEqual([{ action: "squadWrite", op: "plague", sourceUuid: "Actor.sq", memberUuid: "Actor.foe", sux: 3, commanderUuid: "Actor.c" }]);
    foreign.isOwner = true;
    await GM_HANDLERS.squadWrite({ ...emitted[0], sux: 999 }, player);
    expect(foreign.updates).toEqual([]);          // подложное число — отказ
    await GM_HANDLERS.squadWrite(emitted[0], player);
    expect(foreign.updates.at(-1)).toMatchObject({ "flags.warhammer-dbc.plagueShepherdAblative": 3 });
  });
});

describe("Глас Божий и бросок Команды за чужого персонажа", () => {
  const VOICE = { type: "talent", name: "Voice of God / Глас Божий", system: {}, flags: {} };
  it("ГМ: временное Очко получателю — от Командира и от Лидера", async () => {
    squad.system.shortCommand = { active: true, recipientUuid: "Actor.foe" };
    squad.system.risk = 5;
    sarge.items = [VOICE]; sarge.system.characteristics.inf = { bonus: 4 };
    await CS.applySquadWriteRelay({ op: "voiceGrant", sourceUuid: "Actor.sq", memberUuid: "Actor.foe", commanderUuid: "Actor.c" }, player);
    expect(foreign.flags.tempInfamy).toMatchObject({ amount: 1, source: "Voice of God / Глас Божий" });
    delete foreign.flags.tempInfamy;
    squad.system.posts = { leader: { uuid: "Actor.own" } };
    own.items = [VOICE]; own.system.characteristics.inf = { bonus: 4 };
    await CS.applySquadWriteRelay({ op: "voiceGrant", sourceUuid: "Actor.sq", memberUuid: "Actor.foe", commanderUuid: "Actor.own" }, player);
    expect(foreign.flags.tempInfamy).toMatchObject({ amount: 1 });
  });

  it("ГМ: снять Тактику может и не владелец Отряда (командир, запугивающий)", async () => {
    foreign.isOwner = true;
    foreign.items = [{ id: "t1", flags: { "warhammer-dbc": { commandTactic: { source: "Actor.sq" } } } }];
    await CS.applySquadWriteRelay({ op: "tacticRemove", sourceUuid: "Actor.sq", memberUuids: ["Actor.foe"] }, { id: "p2", isGM: false });
    expect(foreign.deleted).toEqual(["t1"]);
  });

  it("ГМ: временное Очко — только получателю Личной Команды и только от Командира", async () => {
    squad.system.shortCommand = { active: true, recipientUuid: "Actor.foe" };
    squad.system.risk = 5;
    await CS.applySquadWriteRelay({ op: "voiceGrant", sourceUuid: "Actor.sq", memberUuid: "Actor.own", commanderUuid: "Actor.c" }, player);
    await CS.applySquadWriteRelay({ op: "voiceGrant", sourceUuid: "Actor.sq", memberUuid: "Actor.foe", commanderUuid: "Actor.own" }, player);
    expect(foreign.flags.tempInfamy).toBeUndefined();
    expect(own.flags.tempInfamy).toBeUndefined();
  });

  it("лист Отряда: Глас Божий и его сгорание чужому — через ГМа; бросок за чужого отдающего — отказ", () => {
    const src = fs.readFileSync(new URL("../../module/sheets/squad-sheet.mjs", import.meta.url), "utf8");
    expect(src).toMatch(/relaySquadWrite\(this\.actor, "voiceGrant"/);
    expect(src).toMatch(/relaySquadWrite\(sheet\.actor, "voiceClear"/);
    expect(src).toMatch(/if \(rollerDoc && !rollerDoc\.isOwner && writesRoller\)\s*return ui\.notifications\.warn/);
  });
});
