// test/rules/logis-phase2.test.mjs — чудеса Логис (core стр. 386–388): Рутина, Логарифм, Пророчество, Ввод.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  LOGIS_ROUTINE_FLAG, LOGIS_LOGARITHM_FLAG, LOGIS_PROPHECY_FLAG, LOGIS_REACTION_FLAG,
  logisCountFor, logisDefenceMods, logisRules, logisSpentFlags, logisCardTarget, logisReactionPool, logisPenalty
} from "../../module/rules/logis-phase2.mjs";
import { LOGIS_FLAG, logisKey, logisSeedSelf, logisDropSelf, logisTotal, logisSpendPlan } from "../../module/rules/logis-data.mjs";
import { duelistEvasionMod } from "../../module/rules/duelist-evasion.mjs";
import { resolveKindOutcome } from "../../module/rules/kind-outcome.mjs";
import "../../module/rules/sources.mjs";
import { resolveTest } from "../../module/rules/resolve-test.mjs";

const tp = (name, sustained = true) => ({ type: "techPower", name, system: { sustained } });
const INPUT = tp("Logis Input / Логис Ввод"), PROPHECY = tp("Logis Prophecy / Логис Пророчество");
const ORK = { uuid: "Actor.ork", name: "Орк", items: [], system: {}, getFlag: () => null };

function priest({ flags = {}, items = [INPUT], rank = "veteran", skills = {} } = {}) {
  const f = { [LOGIS_FLAG]: { [logisKey("Actor.ork")]: { uuid: "Actor.ork", name: "Орк", n: 2 } }, ...flags };
  return {
    uuid: "Actor.priest", name: "Жрец", type: "character", items,
    system: { skills: { logic: { rank, total: 60 }, awareness: { total: 40 }, ...skills }, characteristics: {}, conditions: {} },
    getFlag: (_ns, k) => f[k] ?? null
  };
}

describe("ЛД объекта", () => {
  it("цель — из словаря, сам жрец — максимум, без Логис Ввода — 0", () => {
    expect(logisCountFor(priest(), "Actor.ork")).toBe(2);
    expect(logisCountFor(priest(), "Actor.priest")).toBe(3);
    expect(logisCountFor(priest({ items: [] }), "Actor.ork")).toBe(0);
  });
  it("запись о себе тратится, не входит в счёт объектов и сбрасывается Ходом", () => {
    const seeded = logisSeedSelf({}, "Actor.priest", 3);
    const spent = logisSpendPlan(seeded, "Actor.priest", 1);
    expect(logisCountFor(priest({ flags: { [LOGIS_FLAG]: spent } }), "Actor.priest")).toBe(2);
    expect(logisTotal(spent)).toBe(0);
    expect(logisDropSelf(spent)).toEqual({});
  });
});

describe("Рутина", () => {
  const p = priest({ flags: { [LOGIS_ROUTINE_FLAG]: { targetUuid: "Actor.ork", bonus: 20 } } });
  const auto = ctx => resolveTest({ actor: p, kind: "skill", ...ctx }).autoMods.filter(m => /Рутина/.test(m.label));
  it("+10×ЛД сама встаёт в тест по объекту, и только по нему", () => {
    expect(auto({ skill: "techUse", char: "int", targetActor: ORK })).toMatchObject([{ value: 20 }]);
    expect(auto({ skill: "techUse", char: "int", targetActor: { ...ORK, uuid: "Actor.other" } })).toEqual([]);
  });
  it("активация чуда Логис и кнопка защиты её не берут; Избегание считает по атакующему", () => {
    expect(auto({ skill: "logic", char: "int", targetActor: ORK, logisActivation: true })).toEqual([]);
    expect(auto({ skill: "dodge", char: "ag" })).toEqual([]);
    expect(duelistEvasionMod(p, ORK, { kind: "dodge" }).mod).toBe(20);
    expect(duelistEvasionMod(p, ORK, { kind: "dodge", logisRoutine: 0 }).mod).toBe(0);
  });
  it("проваленная попытка — метка без бонуса", () => {
    const failed = priest({ flags: { [LOGIS_ROUTINE_FLAG]: { targetUuid: "Actor.ork", bonus: 0 } } });
    expect(logisRules(failed, { kind: "skill", skill: "techUse", targetActor: ORK })).toEqual([]);
    expect(logisSpentFlags(failed, "Actor.ork")).toEqual([LOGIS_ROUTINE_FLAG]);
  });
});

describe("Логарифм", () => {
  const p = priest({ flags: { [LOGIS_LOGARITHM_FLAG]: { targetUuid: "Actor.ork", spend: 2 } } });
  it("штраф цели −5 за ЛД; Избегание жреца метку не тратит", () => {
    expect(logisPenalty(2)).toBe(-10);
    expect(logisSpentFlags(p, "Actor.ork", { defence: true })).toEqual([]);
    expect(logisSpentFlags(p, "Actor.ork")).toEqual([LOGIS_LOGARITHM_FLAG]);
    expect(logisDefenceMods(ORK, p, { penalty: -10 })).toMatchObject([{ value: -10 }]);
  });
  it("автоуспех с заданным числом Успехов при любом броске", async () => {
    const out = await resolveKindOutcome(p, {
      baseEff: 10, rv: 90, autoSuccess: true, fixedDeg: 6,
      ctx: { actor: p, kind: "skill", char: "int", skill: "techUse" }
    });
    expect(out.success).toBe(true);
    expect(out.deg).toBe(6);
  });
});

describe("Пророчество", () => {
  const flags = {
    [LOGIS_PROPHECY_FLAG]: { targetUuid: "Actor.ork", name: "Орк" },
    [LOGIS_REACTION_FLAG]: { targetUuid: "Actor.ork", value: 1 }
  };
  const held = priest({ items: [INPUT, PROPHECY], flags });
  it("+5×ЛД жрецу против физических действий цели, цели −5×ЛД", () => {
    expect(logisDefenceMods(held, ORK)).toMatchObject([{ value: 10 }]);
    expect(logisDefenceMods(held, ORK, { physical: false })).toEqual([]);
    expect(logisDefenceMods(ORK, held)).toMatchObject([{ value: -10 }]);
  });
  it("ответ на встречный берёт поправку из правил, снятый Процесс её снимает", () => {
    const val = a => resolveTest({ actor: a, kind: "skill", skill: "athletics", char: "s", logisOpponent: ORK }).autoMods
      .filter(m => /Пророчество/.test(m.label)).map(m => m.value);
    expect(val(held)).toEqual([10]);
    expect(val(priest({ items: [INPUT, tp("Logis Prophecy / Логис Пророчество", false)], flags }))).toEqual([]);
  });
  it("Реакция — только против цели", () => {
    const spent = { ...flags, [LOGIS_REACTION_FLAG]: { targetUuid: "Actor.ork", value: 0 } };
    expect(logisReactionPool(held, ORK)).toBe(1);
    expect(logisReactionPool(held, { uuid: "Actor.other" })).toBe(0);
    expect(logisReactionPool(priest({ items: [INPUT, PROPHECY], flags: spent }), ORK)).toBe(0);
  });
});

describe("Логис Ввод: Logic(I) вместо Awareness(P)", () => {
  const mods = (a, char = "per") => resolveTest({ actor: a, kind: "skill", skill: "awareness", char }).mods
    .filter(m => /Логис Ввод/.test(m.label));
  it("отмеченная галочка на разницу, только в пользу жреца", () => {
    expect(mods(priest())).toMatchObject([{ value: 20, preChecked: true }]);
    expect(mods(priest({ skills: { logic: { rank: "veteran", total: 30 } } }))).toEqual([]);
    expect(mods(priest({ items: [] }))).toEqual([]);
    expect(mods(priest(), "int")).toEqual([]);
  });
});

describe("объект теста по карточке", () => {
  it("явный объект, атакующий карточки защиты, цель атаки", () => {
    expect(logisCardTarget({ logisTarget: "Actor.a" })).toBe("Actor.a");
    expect(logisCardTarget({ defenceTest: { opts: { attackerUuid: "Actor.b" } } })).toBe("Actor.b");
    expect(logisCardTarget({ attack: { targetUuid: "Actor.c" } })).toBe("Actor.c");
    expect(logisCardTarget({})).toBe("");
  });
});
