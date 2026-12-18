// test/rules/logis-data.test.mjs
//
// Логис-Данные (core стр. 386, Logis Input; справка Аудита «Логис-Данные»;
// решение Сергея 01.12: в начале Хода жреца +1 ЛД за каждого видимого врага,
// раз в Раунд на врага).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  logisCap, hasLogisInput, logisKey, logisGainPlan, logisCount, logisSpendPlan, logisFocusGain,
  logisMiracleSpec, LOGIS_FLAG
} from "../../module/rules/logis-data.mjs";

const tp = (name, sustained = false) => ({ type: "techPower", name, system: { sustained } });
const priest = (rank, items = []) => ({ system: { skills: { logic: { rank } } }, items });

describe("потолок ЛД — по уровню Logic", () => {
  it("+0 → 1, +10 → 2, +20 → 3, +30 → 4; без Навыка — 0", () => {
    expect(logisCap(priest("untrained"))).toBe(0);
    expect(logisCap(priest("knows"))).toBe(1);
    expect(logisCap(priest("trained"))).toBe(2);
    expect(logisCap(priest("veteran"))).toBe(3);
    expect(logisCap(priest("expert"))).toBe(4);
  });
  it("Мастерство (Logic) → 5", () => {
    const mastery = { type: "talent", name: "Mastery / Мастерство", system: { aptSource: "logic" } };
    expect(logisCap(priest("expert", [mastery]))).toBe(5);
  });
});

describe("Логис Ввод в Процессах", () => {
  it("копит ЛД только пока держится", () => {
    expect(hasLogisInput(priest("trained", [tp("Logis Input / Логис Ввод", true)]))).toBe(true);
    expect(hasLogisInput(priest("trained", [tp("Logis Input / Логис Ввод")]))).toBe(false);
  });
});

describe("начисление в начале Хода жреца", () => {
  const foes = [{ uuid: "Scene.s.Token.a.Actor.x", name: "Скитарий" }, { uuid: "Actor.b", name: "Сервитор" }];
  it("+1 каждому видимому врагу, не выше потолка", () => {
    let map = {};
    for (let r = 1; r <= 4; r++) map = logisGainPlan(map, foes, 3, `c:${r}`).map;
    expect(logisCount(map, "Actor.b")).toBe(3);
    expect(logisCount(map, "Scene.s.Token.a.Actor.x")).toBe(3);
  });
  it("раз в Раунд на врага: второй Ход в том же Раунде не добавляет", () => {
    const one = logisGainPlan({}, foes, 3, "c:1").map;
    const two = logisGainPlan(one, foes, 3, "c:1");
    expect(logisCount(two.map, "Actor.b")).toBe(1);
    expect(two.gained).toEqual([]);
  });
  it("ключ — без точек (флаг Foundry не разворачивается во вложенные поля)", () => {
    expect(logisKey("Scene.s.Token.a.Actor.x")).not.toMatch(/\./);
    expect(LOGIS_FLAG).toBe("logisData");
  });
});

describe("траты и фокус", () => {
  it("списать k ЛД; не хватает — null", () => {
    const map = logisGainPlan({}, [{ uuid: "Actor.b", name: "Б" }], 3, "c:1").map;
    expect(logisCount(logisSpendPlan(map, "Actor.b", 1), "Actor.b")).toBe(0);
    expect(logisSpendPlan(map, "Actor.b", 2)).toBeNull();
  });
  it("фокус: +1 за 1-й, 4-й, 7-й и 10-й Успехи; провал — 0", () => {
    expect(logisFocusGain({ success: true, deg: 1 })).toBe(1);
    expect(logisFocusGain({ success: true, deg: 3 })).toBe(1);
    expect(logisFocusGain({ success: true, deg: 4 })).toBe(2);
    expect(logisFocusGain({ success: true, deg: 10 })).toBe(4);
    expect(logisFocusGain({ success: false, deg: 5 })).toBe(0);
  });
  it("чудеса Логис: множитель к тесту, нужны ли ЛД, сколько тратят", () => {
    expect(logisMiracleSpec(tp("Logis Routine / Логис Рутина"))).toMatchObject({ per: 5, needs: false, spend: 0, bonusPer: 10 });
    expect(logisMiracleSpec(tp("Logis Clarity / Логис Ясность"))).toMatchObject({ per: 5, needs: true, spend: 1 });
    expect(logisMiracleSpec(tp("Logis Clairvoyance / Логис Ясновидение"))).toMatchObject({ per: 10, needs: true, spend: 0 });
    expect(logisMiracleSpec(tp("Logis Prophecy / Логис Пророчество"))).toMatchObject({ needs: true });
    expect(logisMiracleSpec(tp("Logarithm of Certainty / Логарифм Определённости"))).toMatchObject({ needs: true, spend: "choose" });
    expect(logisMiracleSpec(tp("Numerica Curse / Проклятие Нумерики"))).toBeNull();
  });
});

import fs from "node:fs";
describe("Логис-Данные подключены к игре", () => {
  it("начало Хода жреца начисляет ЛД, кнопка фокуса, сброс при выходе из Процессов", () => {
    const hooks = fs.readFileSync("module/hooks.mjs", "utf8");
    expect(hooks).toMatch(/clearUnseenDetection\(nextCombatant\.actor\)\);\s*\n\s*\/\/[^\n]*\n\s*await logisTurnStart\(nextCombatant\.actor, nextCombatant\.token, combat\)/);
    expect(hooks).toMatch(/\.wh-logis-focus-btn/);
    expect(hooks).toMatch(/registerLogisHooks\(\)/);
  });
  it("активация чуда Логис читает ЛД цели и прибавляет к тесту", () => {
    const src = fs.readFileSync("module/sheets/tabs/tech.mjs", "utf8");
    expect(src).toMatch(/ironMod \+ \(logis\?\.mod \?\? 0\)/);
    expect(src).toMatch(/logisSection,/);
  });
});
