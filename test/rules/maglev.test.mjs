// test/rules/maglev.test.mjs — Маглев Автокефалия и Доктрина Сераф (core стр. 374, 7-core).
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { autocephalyResistOptions, seraphRules, AUTOCEPHALY_KEY } from "../../module/rules/maglev.mjs";

const ch = t => ({ total: t });
describe("Маглев Автокефалия: I вместо S в сопротивлении", () => {
  const has = (_a, k) => k === AUTOCEPHALY_KEY;
  it("к Athletics(S) и голой S добавляется вариант от I; к WS — нет", () => {
    expect(autocephalyResistOptions({}, [{ skill: "athletics", char: "", mod: 0 }], has)).toEqual([{ skill: "athletics", char: "int", mod: 0 }]);
    expect(autocephalyResistOptions({}, [{ skill: "", char: "s", mod: 10 }], has)).toEqual([{ skill: "", char: "int", mod: 10 }]);
    expect(autocephalyResistOptions({}, [{ skill: "", char: "ws", mod: 0 }], has)).toEqual([]);
  });
  it("без чуда в Процессах — ничего", () => {
    expect(autocephalyResistOptions({}, [{ skill: "athletics" }], () => false)).toEqual([]);
  });
});

describe("Доктрина Сераф: I вместо A при Маглев-полёте", () => {
  const power = (name, sustained, traits = []) => ({ type: "techPower", name, system: { sustained },
    flags: { "warhammer-dbc": { mechanics: [{ entries: traits.map(t => ({ kind: "trait", sourceName: t })) }] } } });
  const actor = items => ({ items, system: { characteristics: { int: ch(55), ag: ch(35) } } });
  it("Доктрина + Вознесение (Flyer) в Процессах — +20 к Уклонению без галочки", () => {
    const [r] = seraphRules(actor([power("Doctrina Seraph / Доктрина Сераф", true), power("Maglev Ascension / Маглев Вознесение", true, ["Flyer / Летун (X)"])]));
    expect(r.effects[0]).toMatchObject({ value: 20, auto: true, target: ["skill:dodge", "skill:acrobatics"] });
  });
  it("без полёта или Доктрина не в Процессах — ничего", () => {
    expect(seraphRules(actor([power("Doctrina Seraph", true)]))).toEqual([]);
    expect(seraphRules(actor([power("Doctrina Seraph", false), power("Maglev Ascension", true, ["Flyer / Летун (X)"])]))).toEqual([]);
  });
});

// 7-core (Разобрать): Доктрина Сераф — «раз в Раунд за 1⚡ Уклонение без Реакции».
import { seraphFreeDodgeReady, SERAPH_DODGE_FLAG } from "../../module/rules/maglev.mjs";
describe("Доктрина Сераф: Уклонение без Реакции за 1⚡", () => {
  const power = (name, sustained, traits = []) => ({ type: "techPower", name, system: { sustained },
    flags: { "warhammer-dbc": { mechanics: [{ entries: traits.map(t => ({ kind: "trait", sourceName: t })) }] } } });
  const actor = (items, energy = 2) => ({ items, system: { energy: { value: energy } } });
  const flying = [power("Doctrina Seraph", true), power("Maglev Ascension", true, ["Flyer / Летун (X)"])];
  it("Доктрина + Маглев-полёт + ⚡ — доступно; без ⚡ или полёта — нет", () => {
    expect(seraphFreeDodgeReady(actor(flying))).toBe(true);
    expect(seraphFreeDodgeReady(actor(flying, 0))).toBe(false);
    expect(seraphFreeDodgeReady(actor([power("Doctrina Seraph", true)]))).toBe(false);
    expect(SERAPH_DODGE_FLAG).toBeTruthy();
  });
  it("Уклонение предлагает его до траты Реакции", () => {
    const src = fs.readFileSync("module/combat/defense.mjs", "utf8");
    expect(src).toMatch(/seraphFreeDodgeReady\(actor\)/);
  });
});
