// test/combat/crit-extra.test.mjs — прочие кнопки крита (core-14 п.4, п.6, п.7):
// «только одно Полудействие», запрет Бега/Натиска, тест T+0/T+10.
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { applyCritExtra, critTurnStart, critPenaltyTurnEnd, critNoRunBan, critExtraButtonsHtml }
  from "../../module/combat/crit-penalties.mjs";
import { resetActionEconomy } from "../../module/combat/action-economy.mjs";

// Начало Хода как в hooks.mjs: сброс экономики, затем метка крита.
async function turnStart(a) { await resetActionEconomy(a); await critTurnStart(a); }

function makeActor({ t = 40, ap = 2 } = {}) {
  const flags = {};
  const actor = {
    name: "Цель", uuid: "Actor.t", type: "character", isOwner: true, flags: { "warhammer-dbc": flags },
    system: { characteristics: { t: { total: t } }, actionPoints: { value: ap, max: 2 }, reactions: { value: 1, max: 1 },
      fatigue: { value: 0 }, conditions: {} },
    items: [], effects: [],
    getFlag: (ns, k) => flags[k],
    setFlag: async (ns, k, v) => { flags[k] = v; },
    unsetFlag: async (ns, k) => { delete flags[k]; },
    update: async data => { for (const [p, v] of Object.entries(data)) {
      const parts = p.split("."); let o = actor; for (const x of parts.slice(0, -1)) o = o[x] ??= {}; o[parts.at(-1)] = v; } }
  };
  return actor;
}

beforeEach(() => { resetCaptured(); captured.dice = []; }); // формулы-числа считаются честно

describe("только одно Полудействие", () => {
  it("на 1 Ход: в начале Хода 1 ОД, после конца Хода — снова свободно", async () => {
    const a = makeActor();
    await applyCritExtra(a, "half", { formula: "1" });
    await turnStart(a);
    expect(a.system.actionPoints.value).toBe(1);
    await critPenaltyTurnEnd(a);
    await turnStart(a);
    expect(a.system.actionPoints.value).toBe(2);
  });
  it("крит посреди чужого Хода: счётчик не тратится концом этого Хода", async () => {
    const a = makeActor();
    await applyCritExtra(a, "half", { formula: "1" });
    await critPenaltyTurnEnd(a);           // Ход закончился, но начался без метки
    await turnStart(a);
    expect(a.system.actionPoints.value).toBe(1);
  });
});

describe("запрет Бега и Натиска", () => {
  it("energy/leg/1: два своих Хода, потом снят", async () => {
    const a = makeActor();
    await applyCritExtra(a, "noRun", { turns: 2, test: null });
    expect(critNoRunBan(a)).toMatch(/Бег/);
    for (let i = 0; i < 2; i++) { await critTurnStart(a); await critPenaltyTurnEnd(a); }
    expect(critNoRunBan(a)).toBe("");
  });
  it("chemical/leg/2: успех T+0 — запрета нет; провал 3+ — запрет и 1 Усталости", async () => {
    const a = makeActor({ t: 40 });
    captured.dice = [30];
    await applyCritExtra(a, "noRun", { turns: 1, test: { char: "t", mod: 0, fatigueDof: 3 } });
    expect(critNoRunBan(a)).toBe("");
    captured.dice = [75];                   // 75 против 40 — 4 Провала
    await applyCritExtra(a, "noRun", { turns: 1, test: { char: "t", mod: 0, fatigueDof: 3 } });
    expect(critNoRunBan(a)).toMatch(/Бег/);
    expect(a.system.fatigue.value).toBe(1);
  });
});

describe("кнопки в карточке", () => {
  it("blast/head/2: Полудействие и «Ослеплён и Оглох» одной строкой", () => {
    const html = critExtraButtonsHtml("Взрыв лишает цель зрения и слуха на 1 Раунд. Цель может совершить только одно Полудействие в свой следующий Ход.", "Actor.t");
    expect(html).toMatch(/data-kind="half"/);
    expect(html).toMatch(/data-kind="senses"/);
  });
  it("обычный текст без исходов — пусто", () => {
    expect(critExtraButtonsHtml("Цель получает 1 Усталости.", "Actor.t")).toBe("");
  });
});

import { critPenaltyCombatEnd } from "../../module/combat/crit-penalties.mjs";
describe("конец боя", () => {
  it("сроки в Ходах сняты, часы и «до медпомощи» остались", async () => {
    const a = makeActor();
    await a.setFlag("warhammer-dbc", "critPenalties", [{ id: "r", turnsLeft: 2 }, { id: "h", until: 99999 }, { id: "m", untilHealed: true }]);
    await applyCritExtra(a, "noRun", { turns: 2, test: null });
    await critPenaltyCombatEnd(a);
    expect(a.getFlag("warhammer-dbc", "critPenalties").map(p => p.id)).toEqual(["h", "m"]);
    expect(critNoRunBan(a)).toBe("");
  });
});

import { critPenaltyApplierSweep } from "../../module/combat/crit-penalties.mjs";
describe("подметание по Ходу наложившего (бой)", () => {
  it("конец Хода атакующего в следующем Раунде снимает штраф «1 Раунд»", async () => {
    const a = makeActor();
    await a.setFlag("warhammer-dbc", "critPenalties", [{ id: "x", turnsLeft: 1, appliedBy: "atk", appliedRound: 2 }]);
    const combat = r => ({ round: r, previous: { round: r }, combatants: [{ actor: a }] });
    await critPenaltyApplierSweep(combat(2), "atk");
    expect(a.getFlag("warhammer-dbc", "critPenalties")).toHaveLength(1);
    await critPenaltyApplierSweep(combat(3), "atk");
    expect(a.getFlag("warhammer-dbc", "critPenalties")).toHaveLength(0);
  });
});

import { critPenaltyRows, removeCritPenalty } from "../../module/combat/crit-penalties.mjs";
describe("лист: список и снятие одной записи", () => {
  it("строки штрафов и флагов Хода; ✕ снимает одну, остальные остаются", async () => {
    const a = makeActor();
    await a.setFlag("warhammer-dbc", "critPenalties", [
      { id: "p1", label: "−10 к P и I", turnsLeft: 2 }, { id: "p2", label: "SPD 1", untilHealed: true, careOnly: true },
      { id: "old", label: "истёк", turnsLeft: 0 }]);
    await applyCritExtra(a, "noRun", { turns: 2, test: null });
    expect(critPenaltyRows(a, 0).map(r => [r.id, r.duration])).toEqual([["p1", "2 Р."], ["p2", "до лечения"], ["critNoRun", "2 Ход."]]);
    expect(await removeCritPenalty(a, "p1")).toBe(true);
    expect(await removeCritPenalty(a, "critNoRun")).toBe(true);
    expect(critNoRunBan(a)).toBe("");
    expect(critPenaltyRows(a, 0).map(r => r.id)).toEqual(["p2"]);
    expect(await removeCritPenalty(a, "nope")).toBe(false);
  });
});

import { critPenaltyHoursClock } from "../../module/combat/crit-penalties.mjs";
describe("часы Календаря", () => {
  it("запись «на N часов» снимается, когда срок вышел; прочие остаются", async () => {
    const a = makeActor();
    await a.setFlag("warhammer-dbc", "critPenalties", [{ id: "h", until: 7200 }, { id: "r", turnsLeft: 1 }, { id: "m", untilHealed: true }]);
    await critPenaltyHoursClock(a, { from: 0, to: 3600 });
    expect(a.getFlag("warhammer-dbc", "critPenalties")).toHaveLength(3);
    await critPenaltyHoursClock(a, { from: 3600, to: 7200 });
    expect(a.getFlag("warhammer-dbc", "critPenalties").map(p => p.id)).toEqual(["r", "m"]);
  });
});

import { critPenaltyButtonsHtml } from "../../module/combat/crit-penalties.mjs";
describe("номера кнопок двух блоков крита на одной карточке", () => {
  it("вторичный блок не совпадает с основным", () => {
    const t = "Цель получает штраф –10 на все тесты P и I на 1d5 раундов. Цель может проделать только одно Полудействие в свой следующий Ход.";
    const main = [...critPenaltyButtonsHtml(t, "Actor.t").matchAll(/data-once="([^"]+)"/g)].map(m => m[1]);
    const sec = [...critPenaltyButtonsHtml(t, "Actor.t", "", { secondary: true }).matchAll(/data-once="([^"]+)"/g)].map(m => m[1]);
    expect(main).toEqual(["critPenalty0", "critExtra0"]);
    expect(sec).toEqual(["critPenalty6", "critExtra4"]);
  });
});
