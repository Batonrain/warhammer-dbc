// test/combat/logis-phase2-combat.test.mjs — Логис в бою (core стр. 386–388):
// Реакция Пророчества, снятие меток с карточек, принудительный переброс успешного Уклонения.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { canSpendReaction, spendReaction } from "../../module/combat/action-economy.mjs";
import {
  LOGIS_PROPHECY_FLAG, LOGIS_REACTION_FLAG, LOGIS_ROUTINE_FLAG, LOGIS_LOGARITHM_FLAG, LOGIS_CARD_SKIP, LOGIS_KEEP_LOGARITHM,
  logisDefenceMods, logisReactionPool
} from "../../module/rules/logis-phase2.mjs";
import { LOGIS_FLAG, logisKey } from "../../module/rules/logis-data.mjs";
import { registerLogisPhase2Hooks } from "../../module/combat/logis-phase2.mjs";
import { undoDefenceSuccess, disableCardButtons } from "../../module/combat/defence-reroll.mjs";
import { EVADED_FLAG } from "../../module/rules/flak.mjs";

const NS = "warhammer-dbc";
const ORK = { uuid: "Actor.ork", id: "ork", name: "Орк" };
const tp = name => ({ type: "techPower", name, system: { sustained: true } });

function priest({ flags = {}, reactions = 0, n = 2 } = {}) {
  const store = { [`${NS}.${LOGIS_FLAG}`]: { [logisKey(ORK.uuid)]: { uuid: ORK.uuid, name: "Орк", n } } };
  for (const [k, v] of Object.entries(flags)) store[`${NS}.${k}`] = v;
  const doc = {
    uuid: "Actor.priest", name: "Жрец", type: "character", isOwner: true,
    items: [tp("Logis Input / Логис Ввод"), tp("Logis Prophecy / Логис Пророчество")],
    system: { skills: { logic: { rank: "veteran", total: 60 } }, characteristics: {}, conditions: {},
      actionPoints: { value: 2, max: 2 }, reactions: { value: reactions, max: 1, defenseValue: 0, defenseMax: 0 } }
  };
  doc.getFlag = (scope, key) => store[`${scope}.${key}`];
  doc.setFlag = async (scope, key, v) => { store[`${scope}.${key}`] = v; };
  doc.unsetFlag = async (scope, key) => { delete store[`${scope}.${key}`]; };
  doc.update = async (changes = {}) => {
    for (const [path, v] of Object.entries(changes)) {
      const keys = path.split(".");
      let node = doc;
      for (const k of keys.slice(0, -1)) node = (node[k] ??= {});
      node[keys.at(-1)] = v;
    }
  };
  return doc;
}
const prophecy = { [LOGIS_PROPHECY_FLAG]: { targetUuid: ORK.uuid, name: "Орк" }, [LOGIS_REACTION_FLAG]: { targetUuid: ORK.uuid, value: 1 } };

beforeEach(() => { globalThis.game.combat = { started: true }; });
afterEach(() => { globalThis.game.combat = undefined; });

describe("Реакция Пророчества", () => {
  it("тратится раньше общей и только против цели", async () => {
    const p = priest({ flags: prophecy, reactions: 1 });
    expect(canSpendReaction(p, { forDefense: true, against: { uuid: "Actor.x" } })).toBe(true);
    expect(await spendReaction(p, { forDefense: true, against: ORK })).toBe(true);
    expect(p.getFlag(NS, LOGIS_REACTION_FLAG).value).toBe(0);
    expect(p.system.reactions.value).toBe(1);
  });
  it("без общей Реакции — только против цели", () => {
    const p = priest({ flags: prophecy });
    expect(canSpendReaction(p, { forDefense: true, against: ORK })).toBe(true);
    expect(canSpendReaction(p, { forDefense: true, against: { uuid: "Actor.x" } })).toBe(false);
  });
  it("ЛД на цели кончились — Реакция остаётся, бонуса нет (держит Процесс)", () => {
    const p = priest({ flags: prophecy, n: 0 });
    p.getFlag = ((orig) => (s, k) => k === LOGIS_FLAG ? {} : orig(s, k))(p.getFlag);
    expect(logisReactionPool(p, ORK)).toBe(1);
    expect(logisDefenceMods(p, ORK)).toEqual([]);
  });
});

describe("метки по карточке теста", () => {
  let handler;
  const savedHooks = globalThis.Hooks, savedUser = game.user, savedCM = globalThis.ChatMessage;
  beforeEach(() => {
    globalThis.Hooks = { on: (name, fn) => { if (name === "createChatMessage") handler = fn; } };
    game.user = { id: "u1", targets: [] };
    registerLogisPhase2Hooks();
  });
  afterEach(() => { globalThis.Hooks = savedHooks; game.user = savedUser; globalThis.ChatMessage = savedCM; });

  const card = (flags) => ({ content: `<div class="wh-roll-result">Порог 40</div>`, rolls: [{ formula: "1d100" }], flags: { [NS]: flags }, speaker: {} });
  const marks = { [LOGIS_ROUTINE_FLAG]: { targetUuid: ORK.uuid, bonus: 20 }, [LOGIS_LOGARITHM_FLAG]: { targetUuid: ORK.uuid, spend: 1 } };
  const left = p => [LOGIS_ROUTINE_FLAG, LOGIS_LOGARITHM_FLAG].filter(k => p.getFlag(NS, k));
  const fire = async (p, flags) => {
    globalThis.ChatMessage = { getSpeakerActor: () => p };
    handler(card(flags), {}, "u1");
    await new Promise(r => setTimeout(r, 0));
  };

  it("тест по цели снимает обе метки", async () => {
    const p = priest({ flags: marks });
    await fire(p, { logisTarget: ORK.uuid });
    expect(left(p)).toEqual([]);
  });
  it("Избегание и активация Техночуда Логарифм не тратят", async () => {
    const p = priest({ flags: marks });
    await fire(p, { defenceTest: { opts: { attackerUuid: ORK.uuid } } });
    expect(left(p)).toEqual([LOGIS_LOGARITHM_FLAG]);
    const q = priest({ flags: marks });
    await fire(q, { logisTarget: ORK.uuid, [LOGIS_KEEP_LOGARITHM]: true });
    expect(left(q)).toEqual([LOGIS_LOGARITHM_FLAG]);
  });
  it("карточка переброса и тест самого чуда меток не трогают", async () => {
    const p = priest({ flags: marks });
    await fire(p, { logisTarget: ORK.uuid, [LOGIS_CARD_SKIP]: true });
    expect(left(p)).toEqual([LOGIS_ROUTINE_FLAG, LOGIS_LOGARITHM_FLAG]);
  });
});

describe("принудительный переброс успешного Уклонения", () => {
  it("снимает метку Флака «уклонился»", async () => {
    const p = priest({ flags: { [EVADED_FLAG]: ["a1", "a2"] } });
    await undoDefenceSuccess(p, { undo: { momentum: true, evaded: "a2", banked: 0 }, opts: {} });
    expect(p.getFlag(NS, EVADED_FLAG)).toEqual(["a1"]);
  });
  it("забирает из пула ровно положенный излишек, не ниже нуля", async () => {
    globalThis.game.combat = { started: true, id: "c1", combatant: { id: "k1" } };
    const pool = { "Actor-ork": { turnTag: "c1:k1", successes: 3, penalty: 0 } };
    const p = priest({ flags: { evasionPool: pool } });
    await undoDefenceSuccess(p, { undo: { momentum: false, evaded: "", banked: 2 }, opts: { attackerUuid: ORK.uuid } });
    expect(p.getFlag(NS, "evasionPool")["Actor-ork"].successes).toBe(1);
    await undoDefenceSuccess(p, { undo: { banked: 5 }, opts: { attackerUuid: ORK.uuid } });
    expect(p.getFlag(NS, "evasionPool")["Actor-ork"].successes).toBe(0);
  });
  it("старая карточка: все кнопки гаснут, уже погашенные не трогаются", () => {
    expect(disableCardButtons(`<button class="a" data-x="1">Отскок</button><button disabled class="b">x</button>`))
      .toBe(`<button disabled class="a" data-x="1">Отскок</button><button disabled class="b">x</button>`);
  });
  it("без записи undo ничего не делает", async () => {
    const p = priest({ flags: { [EVADED_FLAG]: ["a1"] } });
    await undoDefenceSuccess(p, { opts: {} });
    expect(p.getFlag(NS, EVADED_FLAG)).toEqual(["a1"]);
  });
});
