// Отложенный призыв (core стр. 395) — rules/delayed-summon.mjs и шаг в apps/ritual-cast.mjs::castRitual.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { castRitual } from "../../module/apps/ritual-cast.mjs";
import { VILEST_RITUAL } from "../../module/rules/demonic-dominion.mjs";
import {
  isDelayableRitual, delayUntil, delayedSummonEntry, splitExpired, hoursLeft, delayedSummonsOf
} from "../../module/rules/delayed-summon.mjs";

beforeEach(() => { resetCaptured(); globalThis.game.user = {}; });

const ch = (t, b = Math.floor(t / 10)) => ({ total: t, bonus: b });
const ritualist = () => {
  const a = { uuid: "Actor.rit", name: "Колдун", type: "character", items: [], flags: {},
    system: { characteristics: { wp: ch(50), inf: ch(40), int: ch(45) }, skills: {}, groupSkills: {} } };
  a.setFlag = async (_s, k, v) => { a.flags["warhammer-dbc"] = { ...(a.flags["warhammer-dbc"] ?? {}), [k]: v }; };
  return a;
};
const baseR = over => ({ name: "Тест", type: "summon", skillValue: "", testChar: "int", gmMod: 50,
  assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
  numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5, demonName: "Кровопускатель", ...over });

describe("Отложенный призыв: правила", () => {
  it("четыре ритуала книги — да, Демонический Владыка — нет", () => {
    expect(isDelayableRitual({ name: VILEST_RITUAL })).toBe(true);
    expect(isDelayableRitual({ name: "Summoning of the Lesser Daemon / Призыв Низшего Демона" })).toBe(true);
    expect(isDelayableRitual({ name: "Summoning of the Daemonic Lord / Призыв Демонического Владыки" })).toBe(false);
  });
  it("срок — I.b часов; истёкшие отделяются, бессрочные не истекают", () => {
    expect(delayUntil({ system: { characteristics: { int: { bonus: 4 } } } }, 100)).toBe(100 + 4 * 3600);
    const a = delayedSummonEntry({ id: "a", demonName: "X", until: 1000 });
    const b = delayedSummonEntry({ id: "b", demonName: "Y", until: null, kind: "xanite" });
    const { live, expired } = splitExpired([a, b], 1001);
    expect(expired.map(e => e.id)).toEqual(["a"]);
    expect(live.map(e => e.id)).toEqual(["b"]);
    expect(hoursLeft(a, 0)).toBe(1);
    expect(hoursLeft(b, 0)).toBeNull();
  });
});

describe("Отложенный призыв: ритуал", () => {
  const item = { id: "r1", name: VILEST_RITUAL, getFlag: () => undefined, system: { ritualType: "summon" } };
  it("отложить — токен не ставится, запись в копилке, кнопка «Выпустить», Владычества сразу нет", async () => {
    captured.dice = [1];
    const calls = [];
    const actor = ritualist();
    await castRitual(baseR(), actor, { item, spawnDemonFn: async (...a) => calls.push(a), delayChoiceFn: async () => true });
    expect(calls).toHaveLength(0);
    const list = delayedSummonsOf(actor);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ demonName: "Кровопускатель", budget: "vilest", startDestabilize: true });
    const html = captured.chat.at(-1).content;
    expect(html).toContain("wh-delayed-summon-btn");
    expect(html).not.toContain("wh-dominion-btn");
  });
  it("не откладывать — как раньше: токен и Владычество", async () => {
    captured.dice = [1];
    const calls = [];
    await castRitual(baseR(), ritualist(), { item, spawnDemonFn: async (...a) => calls.push(a), delayChoiceFn: async () => false });
    expect(calls).toHaveLength(1);
    expect(captured.chat.at(-1).content).toContain("wh-dominion-btn");
  });
  it("Демонический Владыка — вопрос не задаётся", async () => {
    captured.dice = [1];
    let asked = false;
    const lord = { id: "r2", name: "Summoning of the Daemonic Lord / Призыв Демонического Владыки", getFlag: () => undefined, system: { ritualType: "summon" } };
    await castRitual(baseR(), ritualist(), { item: lord, spawnDemonFn: async () => {}, delayChoiceFn: async () => { asked = true; return true; } });
    expect(asked).toBe(false);
  });
});

describe("Отложенный призыв: выпуск и срыв", () => {
  it("отказ призыва — запись остаётся; удача — снимается", async () => {
    const a = ritualist(); a.isOwner = true;
    a.flags["warhammer-dbc"] = { delayedSummons: [delayedSummonEntry({ id: "e1", demonName: "Кровопускатель", until: null })] };
    const before = globalThis.fromUuid;
    globalThis.fromUuid = async () => a;
    try {
      const { releaseDelayedSummon } = await import("../../module/apps/delayed-summon.mjs");
      expect(await releaseDelayedSummon("Actor.rit", "e1", { spawnDemonFn: async () => ({ ok: false }) })).toBe(false);
      expect(delayedSummonsOf(a)).toHaveLength(1);
      expect(await releaseDelayedSummon("Actor.rit", "e1", { spawnDemonFn: async () => ({ ok: true }) })).toBe(true);
      expect(delayedSummonsOf(a)).toHaveLength(0);
    } finally { globalThis.fromUuid = before; }
  });
  it("срыв пишет только активный ГМ", async () => {
    const { sweepDelayedSummons } = await import("../../module/apps/delayed-summon.mjs");
    const gm = { isGM: true };
    const prev = { users: game.users, user: game.user, actors: game.actors, scenes: game.scenes, time: game.time };
    const a = ritualist();
    a.flags["warhammer-dbc"] = { delayedSummons: [delayedSummonEntry({ id: "e1", demonName: "X", until: 10 })] };
    Object.assign(game, { user: { isGM: true }, users: { activeGM: gm }, actors: [a], scenes: [], time: { worldTime: 100 } });
    try {
      await sweepDelayedSummons();
      expect(delayedSummonsOf(a)).toHaveLength(1);
      game.user = gm;
      await Promise.all([sweepDelayedSummons(), sweepDelayedSummons()]);
      expect(delayedSummonsOf(a)).toHaveLength(0);
      expect(captured.chat.filter(m => m.content.includes("сорвался"))).toHaveLength(1);
    } finally { Object.assign(game, prev); }
  });
});
