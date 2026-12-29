// test/rules/rule-gate.test.mjs
//
// Фидбек игроков 27.12, п. 4 (решение Сергея: «1 да, 2 да, 3 да»): настройка мира
// «Строгость правил» — Строго / Предупреждать / Только подсказка. Этап 1: ОД,
// Реакции, Состояния и лимит Атак за Ход идут через одну «дверь» ruleGate; обход
// правила оставляет в чате строку «⚠️ Сделано вопреки правилу: …».

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { spendActionPoints, spendReaction, apSpendGate, reactionSpendGate } from "../../module/combat/action-economy.mjs";
import { attackLimitGate, takeAttackAction } from "../../module/combat/attack-limit.mjs";
import { ruleGate, RULE_STRICTNESS_SETTING } from "../../module/rules/rule-gate.mjs";

function actorFor({ ap = 0, reactions = 0, conditions = [] } = {}) {
  const store = {};
  const doc = {
    name: "Брат Кассий", type: "character", items: [], uuid: "Actor.kas", id: "kas",
    system: { actionPoints: { value: ap, max: 2 }, reactions: { value: reactions, max: 1 },
      conditions: Object.fromEntries(conditions.map(c => [c, true])),
      characteristics: { s: { total: 40, bonus: 4 }, ag: { total: 35, bonus: 3 } } }
  };
  doc.getFlag = (scope, key) => store[`${scope}.${key}`];
  doc.setFlag = async (scope, key, value) => { store[`${scope}.${key}`] = value; };
  doc.unsetFlag = async (scope, key) => { delete store[`${scope}.${key}`]; };
  doc.update = async (changes = {}) => {
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      let node = doc;
      for (const key of keys.slice(0, -1)) node = (node[key] ??= {});
      node[keys.at(-1)] = value;
    }
    return doc;
  };
  return doc;
}

const origGet = globalThis.game.settings.get;
function setMode(mode) {
  globalThis.game.settings.get = (scope, key) =>
    (scope === "warhammer-dbc" && key === RULE_STRICTNESS_SETTING) ? mode : origGet(scope, key);
}

beforeEach(() => { resetCaptured(); globalThis.game.combat = { started: true }; });
afterEach(() => { globalThis.game.settings.get = origGet; });

const overrideLines = () => captured.chat.filter(m => /вопреки правилу/.test(m.content ?? ""));

describe("ruleGate — три режима", () => {
  it("Строго (и без настройки): отказ, окна и строки в чате нет", async () => {
    expect(await ruleGate(actorFor(), "не хватает ОД")).toBe(false);
    setMode("strict");
    expect(await ruleGate(actorFor(), "не хватает ОД")).toBe(false);
    expect(captured.dialog).toBeNull();
    expect(overrideLines()).toHaveLength(0);
  });

  it("Предупреждать: спрашивает; «Да» — пропуск и строка в чат, «Нет» — отказ", async () => {
    setMode("warn");
    expect(await ruleGate(actorFor(), "не хватает ОД")).toBe(true);
    expect(JSON.stringify(captured.dialog)).toMatch(/не хватает ОД/);
    expect(overrideLines()[0].content).toMatch(/Брат Кассий.*не хватает ОД/s);
    resetCaptured();
    captured.confirmAnswer = false;
    expect(await ruleGate(actorFor(), "не хватает ОД")).toBe(false);
    expect(overrideLines()).toHaveLength(0);
  });

  it("Только подсказка: пропуск без вопроса, строка в чат", async () => {
    setMode("hint");
    expect(await ruleGate(actorFor(), "Реакция уже потрачена")).toBe(true);
    expect(captured.dialog).toBeNull();
    expect(overrideLines()).toHaveLength(1);
  });
});

describe("Этап 1: ОД, Реакции, Состояния, лимит Атак", () => {
  it("ОД: Строго — нет ОД, действие не проходит", async () => {
    const a = actorFor({ ap: 0 });
    expect(await spendActionPoints(a, 1)).toBe(false);
  });

  it("ОД: Предупреждать — «Да», действие проходит, ОД в ноль, не в минус", async () => {
    setMode("warn");
    const a = actorFor({ ap: 1 });
    expect(await spendActionPoints(a, 2)).toBe(true);
    expect(a.system.actionPoints.value).toBe(0);
    expect(overrideLines()).toHaveLength(1);
  });

  it("Состояние (Оглушён): Только подсказка — действие проходит с пометкой", async () => {
    setMode("hint");
    const a = actorFor({ ap: 2, conditions: ["stunned"] });
    expect(await spendActionPoints(a, 1, { physical: true })).toBe(true);
    expect(a.system.actionPoints.value).toBe(1);
    expect(overrideLines()[0].content).toMatch(/Оглуш/i);
  });

  it("Реакция: нет Реакции — Строго отказ, Только подсказка — проходит, пул не уходит в минус", async () => {
    const a = actorFor({ reactions: 0 });
    expect(await spendReaction(a)).toBe(false);
    setMode("hint");
    expect(await spendReaction(a)).toBe(true);
    expect(a.system.reactions.value).toBe(0);
    expect(overrideLines()).toHaveLength(1);
  });

  it("лимит Атак: исчерпан — Строго отказ, Предупреждать — по «Да» проходит; пометка — когда атака состоялась", async () => {
    const a = actorFor({ ap: 2 });
    await a.setFlag("warhammer-dbc", "attackActionsThisTurn", 1);
    expect(await attackLimitGate(a)).toBe(false);
    setMode("warn");
    expect(await attackLimitGate(a)).toBe(true);
    expect(overrideLines()).toHaveLength(0);           // окно атаки ещё может отказать
    expect(await attackLimitGate(a)).toBe(true);       // сорвалась, вторая попытка — пометка не копится
    await takeAttackAction(a);
    expect(overrideLines()).toHaveLength(1);
    expect(overrideLines()[0].content).toMatch(/Лимит Атак/);
  });

  it("ОД: Предупреждать, ответ «Нет» — действие не проходит, ОД целы, пометки нет", async () => {
    setMode("warn");
    captured.confirmAnswer = false;
    const a = actorFor({ ap: 1 });
    expect(await spendActionPoints(a, 2)).toBe(false);
    expect(a.system.actionPoints.value).toBe(1);
    expect(overrideLines()).toHaveLength(0);
  });

  it("кнопки на листе: в мягких режимах не гаснут, подсказка остаётся", () => {
    const a = actorFor({ ap: 0, reactions: 0 });
    expect(apSpendGate(a, 1).disabled).toBe(true);
    setMode("warn");
    expect(apSpendGate(a, 1)).toMatchObject({ disabled: false, title: expect.stringMatching(/ОД/) });
    expect(reactionSpendGate(a).disabled).toBe(false);
  });
});
