// test/combat/crit-extra.test.mjs — прочие кнопки крита (core-14 п.4, п.6, п.7):
// «только одно Полудействие», запрет Бега/Натиска, тест T+0/T+10.
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { applyCritExtra, critTurnStart, critPenaltyTurnEnd, critNoRunBan, critExtraButtonsHtml }
  from "../../module/combat/crit-penalties.mjs";

function makeActor({ t = 40, ap = 2 } = {}) {
  const flags = {};
  const actor = {
    name: "Цель", uuid: "Actor.t", isOwner: true, flags: { "warhammer-dbc": flags },
    system: { characteristics: { t: { total: t } }, actionPoints: { value: ap }, fatigue: { value: 0 }, conditions: {} },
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
    await critTurnStart(a);
    expect(a.system.actionPoints.value).toBe(1);
    await critPenaltyTurnEnd(a);
    a.system.actionPoints.value = 2;
    await critTurnStart(a);
    expect(a.system.actionPoints.value).toBe(2);
  });
  it("крит посреди чужого Хода: счётчик не тратится концом этого Хода", async () => {
    const a = makeActor();
    await applyCritExtra(a, "half", { formula: "1" });
    await critPenaltyTurnEnd(a);           // Ход закончился, но начался без метки
    await critTurnStart(a);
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
