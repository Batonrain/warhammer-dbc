// test/combat/beyond-human.test.mjs
//
// За Гранью Человека, вторая половина (стр. 62, combat/beyond-human.mjs):
// «оставить первый результат» переброса за Очко. Данные карточки, возврат
// Очка, гашение карточки переброса; стыковка с hooks.mjs — по исходникам, как в
// test/combat/card-once.test.mjs.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  BEYOND_HUMAN_FLAG, beyondHumanRerollData, beyondHumanDataOf, keepFirstButtonHtml,
  voidedContent, keepFirstResult
} from "../../module/combat/beyond-human.mjs";

const NS = "warhammer-dbc";

const bh = aptSource => ({ type: "talent", name: "Beyond Human / За Гранью Человека", system: { aptSource } });
function fakeActor({ talent = "ws", fate = 2, fateMax = 5 } = {}) {
  const updates = [];
  const actor = {
    uuid: "Actor.a1", name: "Тестовый", isOwner: true, type: "character",
    items: talent ? [bh(talent)] : [],
    system: { fate: { value: fate, max: fateMax }, alignment: "renegade" },
    getFlag: () => undefined,
    async update(u) { updates.push(u); },
    updates
  };
  return actor;
}
let seq = 0;
function fakeMessage(flags = {}, { isOwner = true } = {}) {
  return {
    id: `bh${++seq}`, isOwner, flags: { [NS]: { ...flags } }, content: "<div class=\"wh-roll-result\"><button>x</button></div>",
    speaker: {}, updates: [],
    getFlag(ns, k) { return this.flags[ns]?.[k]; },
    async setFlag(ns, k, v) { (this.flags[ns] ??= {})[k] = v; },
    async update(u) { this.updates.push(u); if (u.content) this.content = u.content; }
  };
}

let prev;
beforeEach(() => {
  resetCaptured();
  prev = { socket: game.socket, users: game.users, user: game.user, fromUuid: globalThis.fromUuid };
  game.socket = { emit() {} };
  game.users = Object.assign([], { activeGM: { id: "gm" } });
  game.user = { id: "u1" };
});
afterEach(() => { Object.assign(game, prev); globalThis.fromUuid = prev.fromUuid; });

describe("За Гранью Человека: данные карточки переброса", () => {
  it("нет Таланта на эту Характеристику — данных нет, кнопки не будет", () => {
    expect(beyondHumanRerollData(fakeActor({ talent: "bs" }), { charKey: "ws", firstRv: 40, threshold: 50 })).toBeNull();
    expect(beyondHumanRerollData(fakeActor({ talent: null }), { charKey: "ws", firstRv: 40, threshold: 50 })).toBeNull();
  });

  it("своё Очко: данные помнят, что вернуть, и откуда оно списано", () => {
    const data = beyondHumanRerollData(fakeActor(), { charKey: "ws", firstRv: 40, threshold: 50,
      spend: { tempSpent: 1, poolSpent: 0, tempSource: "Глас Божий", tempRestriction: "" } });
    expect(data).toMatchObject({ charKey: "ws", firstRv: 40, threshold: 50, own: true, temp: true, tempSource: "Глас Божий" });
  });

  it("Очко Чемпиона: своего не возвращаем, данные помнят Чемпиона и его временный запас", () => {
    const data = beyondHumanRerollData(fakeActor(), { charKey: "ws", firstRv: 40, threshold: 50, spend: null });
    expect(data.own).toBe(false);
    expect(data.championUuid).toBeUndefined();
    const champ = { uuid: "Actor.champ", name: "Чемпион" };
    const d2 = beyondHumanRerollData(fakeActor(), { charKey: "ws", firstRv: 40, threshold: 50, spend: null,
      champion: champ, championSpend: { tempSpent: 1, tempSource: "Глас Божий" } });
    expect(d2).toMatchObject({ own: false, championUuid: "Actor.champ", championName: "Чемпион", championTemp: true, championTempSource: "Глас Божий" });
  });

  it("данные читаются и из флага теста, и из опций атаки", () => {
    const data = { actorUuid: "Actor.a1", charKey: "ws", firstRv: 12 };
    expect(beyondHumanDataOf(fakeMessage({ [BEYOND_HUMAN_FLAG]: data }))).toEqual(data);
    expect(beyondHumanDataOf(fakeMessage({ attack: { opts: { [BEYOND_HUMAN_FLAG]: data } } }))).toEqual(data);
    expect(beyondHumanDataOf(fakeMessage({}))).toBeNull();
  });
});

describe("За Гранью Человека: кнопка и гашение карточки", () => {
  it("кнопка называет первый результат; на использованной карточке отключена", () => {
    const html = keepFirstButtonHtml({ actorUuid: "Actor.a1", firstRv: 37, own: true });
    expect(html).toContain("wh-beyond-human-keep-btn");
    expect(html).toContain("(37)");
    expect(html).not.toMatch(/\sdisabled/);
    expect(keepFirstButtonHtml({ actorUuid: "Actor.a1", firstRv: 37, own: true }, { used: true })).toMatch(/\sdisabled/);
    expect(keepFirstButtonHtml(null)).toBe("");
  });

  it("гашение: пометка сверху, все кнопки отключены", () => {
    const out = voidedContent(`<div><button class="a">1</button><button>2</button></div>`);
    expect(out).toContain("Аннулировано");
    expect(out.match(/<button disabled/g)).toHaveLength(2);
  });
});

describe("За Гранью Человека: оставить первый результат", () => {
  const data = (extra = {}) => ({ actorUuid: "Actor.a1", charKey: "ws", firstRv: 30, threshold: 50, own: true, temp: false, ...extra });

  it("возвращает потраченное Очко, гасит карточку и объявляет первый результат", async () => {
    const actor = fakeActor({ fate: 1 });
    globalThis.fromUuid = async () => actor;
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data() });
    expect(await keepFirstResult(message)).toBe(true);
    expect(actor.updates).toEqual([{ "system.fate.value": 2 }]);
    expect(message.content).toContain("Аннулировано");
    expect(captured.chat.at(-1)?.content ?? "").toContain("Переброс аннулирован");
    expect(message.flags[NS].beyondHumanKept).toBe(true);
  });

  it("второй клик ничего не возвращает повторно", async () => {
    const actor = fakeActor({ fate: 1 });
    globalThis.fromUuid = async () => actor;
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data() });
    await keepFirstResult(message);
    expect(await keepFirstResult(message)).toBe(false);
    expect(actor.updates).toHaveLength(1);
  });

  it("Очко Чемпиона (596-r13): возвращается Чемпиону своим клиентом, у персонажа не растёт", async () => {
    const actor = fakeActor({ fate: 1 });
    const champ = fakeActor({ fate: 0, fateMax: 3 });
    champ.uuid = "Actor.champ"; champ.name = "Чемпион";
    globalThis.fromUuid = async u => (u === "Actor.champ" ? champ : actor);
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data({ own: false, championUuid: "Actor.champ", championName: "Чемпион" }) });
    expect(await keepFirstResult(message)).toBe(true);
    expect(actor.updates).toEqual([]);
    expect(champ.updates).toEqual([{ "system.fate.value": 1 }]);
    expect(message.flags[NS].beyondHumanChampRefund).toBe(true);
    expect(captured.chat.at(-1)?.content ?? "").toContain("Очко возвращено Чемпиону");
  });

  it("Очко Чемпиона чужим клиентом — просьба МИ по сокету, с id карточки", async () => {
    const actor = fakeActor({ fate: 1 });
    const champ = fakeActor({ fate: 0 });
    champ.uuid = "Actor.champ"; champ.isOwner = false;
    globalThis.fromUuid = async u => (u === "Actor.champ" ? champ : actor);
    const sent = [];
    game.socket = { emit: (_c, d) => sent.push(d) };
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data({ own: false, championUuid: "Actor.champ" }) });
    expect(await keepFirstResult(message)).toBe(true);
    expect(champ.updates).toEqual([]);
    expect(sent).toContainEqual(expect.objectContaining({ action: "inspiringPresenceRefund", messageId: message.id, championUuid: "Actor.champ" }));
  });

  it("старая карточка без данных Чемпиона: гасится, Очко никому не возвращается", async () => {
    const actor = fakeActor({ fate: 1 });
    globalThis.fromUuid = async () => actor;
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data({ own: false }) });
    expect(await keepFirstResult(message)).toBe(true);
    expect(actor.updates).toEqual([]);
    expect(message.content).toContain("Аннулировано");
  });

  it("не владелец персонажа — отказ, ничего не меняется", async () => {
    const actor = fakeActor({ fate: 1 });
    actor.isOwner = false;
    globalThis.fromUuid = async () => actor;
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data() });
    expect(await keepFirstResult(message)).toBe(false);
    expect(actor.updates).toEqual([]);
  });

  it("Талант на другую Характеристику — отказ", async () => {
    const actor = fakeActor({ talent: "bs", fate: 1 });
    globalThis.fromUuid = async () => actor;
    const message = fakeMessage({ [BEYOND_HUMAN_FLAG]: data({ charKey: "ws" }) });
    expect(await keepFirstResult(message)).toBe(false);
    expect(actor.updates).toEqual([]);
  });
});

// ── Стыковка по исходникам ────────────────────────────────────────────────
const ROOT  = path.resolve(import.meta.dirname, "../..");
const HOOKS = fs.readFileSync(path.join(ROOT, "module/hooks.mjs"), "utf8");

describe("стыковка: меню Очков и карточки (hooks.mjs)", () => {
  it("переброс теста кладёт данные в флаги новой карточки", () => {
    const at = HOOKS.indexOf("const bhTest");
    expect(at).toBeGreaterThan(0);
    expect(HOOKS.slice(at, at + 400)).toMatch(/beyondHumanRerollData\(actor/);
    expect(HOOKS).toMatch(/\[BEYOND_HUMAN_FLAG\]: bhTest/);
  });

  it("переброс атаки несёт данные в опциях, старая метка сбрасывается", () => {
    const at = HOOKS.indexOf("const bhAtk");
    expect(at).toBeGreaterThan(0);
    expect(HOOKS.slice(at, at + 1100)).toMatch(/delete atkOpts\[BEYOND_HUMAN_FLAG\]/);
    expect(HOOKS.slice(at, at + 1100)).toMatch(/\[BEYOND_HUMAN_FLAG\]: bhAtk/);
  });

  it("Очко Чемпиона не возвращается: spend для него — null", () => {
    expect(HOOKS.match(/spend: champion \? null : reroll1/g)).toHaveLength(2);
    expect(HOOKS.match(/champion, championSpend: champion \? reroll1 : null/g)).toHaveLength(2);
  });

  it("сокет возврата Очка Чемпиона подключён у МИ (module/socket-handlers.mjs)", () => {
    const MAIN = fs.readFileSync(path.join(ROOT, "module/socket-handlers.mjs"), "utf8");
    const at = MAIN.indexOf(`inspiringPresenceRefund: async (data, requester)`);
    expect(at).toBeGreaterThan(0);
    expect(MAIN.slice(at, at + 300)).toMatch(/applyInspiringRefundRelay\(data, requester\)/);
  });

  it("кнопка «оставить первый» гаснет по отметке, что ставит обработчик", () => {
    const at = HOOKS.indexOf("keepFirstButtonHtml(bhData");
    expect(HOOKS.slice(at, at + 200)).toMatch(/cardOnceUsed\(message, "beyondHumanKept"\)/);
  });

  it("Мастерство: пункт меню гаснет по отметке и зовёт обработчик с сообщением", () => {
    const at = HOOKS.indexOf("const masteryOffer");
    expect(HOOKS.slice(at, at + 250)).toMatch(/!cardOnceUsed\(message, "masteryAutoSuccessUsed"\)/);
    const click = HOOKS.indexOf("btnMastery?.addEventListener");
    expect(HOOKS.slice(click, click + 400)).toMatch(/masteryAutoSuccessOnCard\(actor, skillTest, message\)/);
  });
});

// Sahara 62-6d8b п.3: тесты без листа (Страх, кнопки элитных архетипов) несут
// Характеристику во флаге testChar — переброс за Очко получает «оставить первый».
import { rerolledTestChar, TEST_CHAR_FLAG } from "../../module/combat/beyond-human.mjs";
import { _executeFearRoll } from "../../module/combat/fear.mjs";
import { rollCultTest } from "../../module/combat/cult-common.mjs";

describe("Характеристика переброшенной карточки", () => {
  it("тест с листа — из skillTest, иначе — из testChar", () => {
    expect(rerolledTestChar({ skillTest: { char: "ag" }, [TEST_CHAR_FLAG]: "wp" })).toBe("ag");
    expect(rerolledTestChar({ [TEST_CHAR_FLAG]: "wp" })).toBe("wp");
    expect(rerolledTestChar({})).toBe(null);
    expect(rerolledTestChar(undefined)).toBe(null);
  });
  it("hooks.mjs берёт Характеристику через rerolledTestChar", () => {
    const at = HOOKS.indexOf("const bhChar");
    expect(at).toBeGreaterThan(0);
    expect(HOOKS.slice(at, at + 300)).toMatch(/rerolledTestChar\(message\.flags/);
    expect(HOOKS.slice(at, at + 300)).toMatch(/charKey: bhChar/);
  });
  it("карточка Страха несёт testChar", async () => {
    resetCaptured();
    captured.nextRoll = 99;
    const actor = { id: "a1", name: "Ф", items: [], effects: [], getFlag: () => undefined, update: async () => {},
      createEmbeddedDocuments: async () => [],
      system: { characteristics: { wp: { total: 40 } }, fatigue: { value: 0, max: 0 }, fate: { value: 0 } } };
    await _executeFearRoll(actor, 1, "important", 0, 0);
    expect(captured.chat.at(-1).flags?.[NS]?.[TEST_CHAR_FLAG]).toBe("wp");
  });
  it("карточка теста кнопки элитного архетипа (один тест) несёт testChar", async () => {
    resetCaptured();
    const actor = { id: "a2", uuid: "Actor.a2", name: "К", items: [], getFlag: () => undefined,
      system: { characteristics: { wp: { total: 40 }, int: { total: 40 } }, skills: {} } };
    await rollCultTest(actor, { title: "Т", tests: [{ char: "wp" }] });
    expect(captured.chat.at(-1).flags?.[NS]?.[TEST_CHAR_FLAG]).toBe("wp");
    resetCaptured();
    await rollCultTest(actor, { title: "Т", tests: [{ skill: "deceive", charOverride: "int" }] });
    expect(captured.chat.at(-1).flags?.[NS]?.[TEST_CHAR_FLAG]).toBe("int");
  });
});

describe("Вера и Пламя (Огненные Ангелы, М3В): отмена траты Очка Бесчестия раз за сцену", () => {
  const angel = () => {
    const a = fakeActor({ talent: null });
    const flags = {};
    a.system.race = "astartes";
    a.system.geneSeed = { legion: "XIII", chapter: "fireangels", cultureLegion: "", cultureChapter: "" };
    a.flags = { [NS]: flags };
    a.getFlag = (_s, k) => flags[k];   // ключи usageLimits.* — плоско: заглушка Foundry не разбирает пути
    a.setFlag = async (_s, k, v) => { flags[k] = v; };
    return a;
  };
  it("переброс за своё Очко — данные с меткой faith; за чужое или без Культуры — нет", () => {
    const d = beyondHumanRerollData(angel(), { charKey: "ws", firstRv: 23, threshold: 50, spend: { poolValue: 1 } });
    expect(d).toMatchObject({ faith: true, own: true, firstRv: 23 });
    expect(keepFirstButtonHtml(d)).toMatch(/Вера и Пламя: отменить трату/);
    expect(beyondHumanRerollData(angel(), { charKey: "ws", firstRv: 23, threshold: 50, spend: null })).toBeNull();
    expect(beyondHumanRerollData(fakeActor({ talent: null }), { charKey: "ws", firstRv: 23, threshold: 50, spend: { poolValue: 1 } })).toBeNull();
  });
  it("отмена возвращает Очко и тратит лимит сцены: вторая отмена в сцене — нельзя", async () => {
    const a = angel();
    globalThis.fromUuid = async () => a;
    const data = beyondHumanRerollData(a, { charKey: "ws", firstRv: 23, threshold: 50, spend: { poolValue: 1 } });
    expect(await keepFirstResult(fakeMessage({ [BEYOND_HUMAN_FLAG]: data }))).toBe(true);
    expect(a.updates.length).toBeGreaterThan(0);
    expect(beyondHumanRerollData(a, { charKey: "ws", firstRv: 23, threshold: 50, spend: { poolValue: 1 } })).toBeNull();
    expect(await keepFirstResult(fakeMessage({ [BEYOND_HUMAN_FLAG]: data }))).toBe(false);
  });
});
