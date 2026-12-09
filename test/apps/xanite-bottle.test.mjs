// Ксанитские Врата (core стр. 391) и Ад в Бутылке (стр. 398): хранение призыва.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { castRitual, ritualThreshold } from "../../module/apps/ritual-cast.mjs";
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";
import { delayedSummonsOf, xaniteEntry, delayedSummonEntry } from "../../module/rules/delayed-summon.mjs";
import { bottleGrudgePenalty, dominionImmunity, isDominionImmune, BOTTLE_YEAR } from "../../module/rules/hell-bottle.mjs";
import { SECONDS_PER_ROUND } from "../../module/rules/condition-duration.mjs";
import { releaseXanite, releaseDelayedSummon } from "../../module/apps/delayed-summon.mjs";

beforeEach(() => { resetCaptured(); globalThis.game.user = { isGM: true }; });

const NS = "warhammer-dbc";
const ch = (t, b = Math.floor(t / 10)) => ({ total: t, bonus: b });
const gate = () => ({ id: "g", type: "techPower", name: "Xanite Gate / Ксанитские Врата", system: {}, update: async function (u) { if ("system.compiled" in u) this.system.compiled = u["system.compiled"]; } });
const person = (uuid, name, items = []) => {
  const a = { uuid, name, type: "character", items, flags: {}, isOwner: true,
    system: { characteristics: { wp: ch(50), inf: ch(40), int: ch(45) }, skills: {}, groupSkills: {} } };
  a.getFlag = (_s, k) => a.flags[NS]?.[k];
  a.setFlag = async (_s, k, v) => { a.flags[NS] = { ...(a.flags[NS] ?? {}), [k]: v }; };
  return a;
};
const daemon = (wp = 10) => ({ ...person("Actor.dem", "Bloodletter / Кровопускатель"), type: "daemon",
  system: { characteristics: { wp: ch(wp), inf: ch(30) } }, getActiveTokens: () => [] });
const baseR = over => ({ name: "Тест", type: "summon", skillValue: "", testChar: "int", gmMod: 50,
  assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
  numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5, demonName: "Кровопускатель", ...over });
const lord = { id: "r2", name: "Summoning of the Daemonic Lord / Призыв Демонического Владыки", getFlag: () => undefined, system: { ritualType: "summon" } };
const bottleItem = { id: "r3", name: "Hell in a Bottle / Ад в Бутылке", getFlag: () => undefined, system: { ritualType: "summon" } };

describe("Ксанитские Врата", () => {
  it("участник-техножрец запирает призыв: запись у него, Славословие скомпилировано, токена нет", async () => {
    captured.dice = [1];
    const g = gate(), priest = person("Actor.mag", "Магос", [g]), spawned = [];
    await castRitual(baseR({ assistantList: [{ uuid: priest.uuid, actor: priest, role: "assistant" }] }), person("Actor.rit", "Колдун"),
      { item: lord, spawnDemonFn: async () => spawned.push(1), delayChoiceFn: async (_a, _n, o) => ({ gate: o.gates[0] }) });
    expect(spawned).toHaveLength(0);
    expect(delayedSummonsOf(priest)).toHaveLength(1);
    expect(delayedSummonsOf(priest)[0]).toMatchObject({ kind: "xanite", until: null, demonName: "Кровопускатель" });
    expect(g.system.compiled).toBe(true);
  });
  it("активация выпускает; отказ призыва — остаётся запертым и скомпилированным", async () => {
    const g = gate(), priest = person("Actor.mag", "Магос", [g]);
    priest.flags[NS] = { delayedSummons: [xaniteEntry("e", { demonName: "X", successes: 3 })] };
    const before = globalThis.fromUuid; globalThis.fromUuid = async () => priest;
    try {
      expect(await releaseXanite(priest, g, { spawnDemonFn: async () => ({ ok: false }) })).toContain("не удалось");
      expect(g.system.compiled).toBe(true);
      expect(await releaseXanite(priest, g, { spawnDemonFn: async () => ({ ok: true }) })).toContain("выпущен");
      expect(delayedSummonsOf(priest)).toHaveLength(0);
      expect(await releaseXanite(priest, g)).toContain("ничего не заперто");
    } finally { globalThis.fromUuid = before; }
  });
  it("сокет: только тому, у кого есть Врата", () => {
    const op = { kind: "xaniteLock", demonName: "X", successes: 1, budget: "", startDestabilize: true, ritualName: "", dominionMods: [] };
    const initiator = person("Actor.rit", "Колдун");
    expect(checkTargetWrite(op, { initiatorOwned: true, initiator, target: person("a", "b", [gate()]) }).ok).toBe(true);
    expect(checkTargetWrite(op, { initiatorOwned: true, initiator, target: person("a", "b") }).ok).toBe(false);
  });
});

describe("Ад в Бутылке", () => {
  it("без цели (T) — отказ ДО 8 ч Инструктора: повторный клик не двигает Календарь дважды", async () => {
    let moved = 0;
    const savedTime = game.time;
    game.time = { worldTime: 0, advance: async s => { moved += s; } };
    try {
      const actor = person("Actor.rit", "Колдун", [{ type: "talent", name: "Instructor / Инструктор", system: {} }]);
      const res = await castRitual(baseR({ instructorPrepared: true }), actor, { item: bottleItem, dominionDemonsFn: () => [] });
      expect(res).toBeNull();
      expect(moved).toBe(0);
      expect(captured.chat).toEqual([]);
    } finally { game.time = savedTime; }
  });
  it("победа во встречном тесте — запись на Успехи лет, обида участнику, призыв не идёт", async () => {
    captured.dice = [1, 99];
    const actor = person("Actor.rit", "Колдун"), spawned = [];
    const res = await castRitual(baseR(), actor, { item: bottleItem, spawnDemonFn: async () => spawned.push(1), dominionDemonsFn: () => [daemon()] });
    expect(res.success).toBe(true);
    expect(spawned).toHaveLength(0);
    const [e] = delayedSummonsOf(actor);
    expect(e).toMatchObject({ kind: "bottle", successes: res.deg });
    expect(e.until).toBe((Number(game.time?.worldTime) || 0) + res.deg * BOTTLE_YEAR);
    expect(actor.flags[NS].bottleGrudges).toEqual(["Bloodletter / Кровопускатель"]);
    expect(captured.chat.at(-1).content).toContain("Разбить сосуд");
  });
  it("демон перебросил — Провал, записи нет", async () => {
    captured.dice = [90, 1, 50];
    const actor = person("Actor.rit", "Колдун");
    const res = await castRitual(baseR({ gmMod: 0 }), actor, { item: bottleItem, dominionDemonsFn: () => [daemon(90)] });
    expect(res.success).toBe(false);
    expect(delayedSummonsOf(actor)).toHaveLength(0);
  });
  it("без отмеченного демона ритуал не проводится", async () => {
    expect(await castRitual(baseR(), person("Actor.rit", "Колдун"), { item: bottleItem, dominionDemonsFn: () => [] })).toBe(null);
  });
  it("−30 к призыву того же демона любым участником", () => {
    const p = person("p", "Ассистент"); p.flags[NS] = { bottleGrudges: ["Bloodletter / Кровопускатель"] };
    expect(bottleGrudgePenalty("Кровопускатель", [person("x", "y"), p])).toBe(-30);
    expect(bottleGrudgePenalty("Демонетта", [p])).toBe(0);
    const t = ritualThreshold(baseR(), p, lord).threshold;
    expect(t).toBe(ritualThreshold(baseR({ demonName: "Демонетта" }), p, lord).threshold - 30);
  });
  it("иммунитет к Владычеству — 5×Успехи Ходов", () => {
    const d = { flags: { [NS]: { dominionImmune: dominionImmunity(2, { combat: { id: "c", round: 3 } }) } } };
    expect(isDominionImmune(d, { combat: { id: "c", round: 12 } })).toBe(true);
    expect(isDominionImmune(d, { combat: { id: "c", round: 13 } })).toBe(false);
    const out = { flags: { [NS]: { dominionImmune: dominionImmunity(1, { now: 100 }) } } };
    expect(isDominionImmune(out, { now: 99 + 5 * SECONDS_PER_ROUND })).toBe(true);
    expect(isDominionImmune(out, { now: 100 + 5 * SECONDS_PER_ROUND })).toBe(false);
  });
  it("«Разбить сосуд» — тот же демон, враждебный, с иммунитетом; и после срока тоже", async () => {
    const actor = person("Actor.rit", "Колдун"), calls = [];
    actor.flags[NS] = { delayedSummons: [{ ...delayedSummonEntry({ id: "b", demonName: "X", successes: 3, until: -1, kind: "bottle" }), demonUuid: "Actor.dem" }] };
    const before = globalThis.fromUuid; globalThis.fromUuid = async () => actor;
    try {
      expect(await releaseDelayedSummon(actor.uuid, "b", { spawnDemonFn: async (...a) => { calls.push(a); return { ok: true }; } })).toBe(true);
    } finally { globalThis.fromUuid = before; }
    expect(calls[0][2]).toMatchObject({ demonUuid: "Actor.dem", hostile: true, immuneSuccesses: 3, startDestabilize: true });
    expect(captured.chat.at(-1).content).not.toContain("wh-dominion-btn");
  });
});
