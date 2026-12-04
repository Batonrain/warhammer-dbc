// Вампир: укус с Реакциями и Unnatural за Жажду (595-r7, core стр. 157–158).
import { describe, it, expect } from "vitest";
import { vampireStage, biteTotals, thirstUnnaturalSeconds, thirstUnnaturalBonus, thirstUnnaturalRaise,
  thirstUnnaturalDrop } from "../../module/rules/vampire-thirst.mjs";

const vamp = stage => ({ items: [{ type: "trait", name: "The Thirst / Жажда" },
  ...Array.from({ length: stage }, (_, i) => ({ type: "talent", name: `Pact Stage ${i + 1} / Стадия Пакта ${i + 1}` }))] });

describe("Укус Вампира", () => {
  it("Стадия по Талантам; без Жажды — 0", () => {
    expect(vampireStage(vamp(3))).toBe(3);
    expect(vampireStage({ items: [{ type: "talent", name: "Pact Stage 2" }] })).toBe(0);
  });
  it("база: без Стадий 2d10/1/1, со Стадии 1 — 3d10/2/2; Реакции до Стадии 2 не помогают", () => {
    expect(biteTotals(0, 1)).toMatchObject({ dice: 2, bleed: 1, thirst: 1, reactions: 0 });
    expect(biteTotals(1, 1)).toMatchObject({ dice: 3, bleed: 2, thirst: 2, reactions: 0 });
  });
  it("Стадия 2: +1d10/1/1 за Реакцию; 3: +2d10/2/2; 4: до двух Реакций", () => {
    expect(biteTotals(2, 1)).toMatchObject({ dice: 4, bleed: 3, thirst: 3 });
    expect(biteTotals(3, 2)).toMatchObject({ dice: 5, reactions: 1 });
    expect(biteTotals(4, 2)).toMatchObject({ dice: 7, bleed: 6, thirst: 6, reactions: 2 });
  });
});

describe("Unnatural за Жажду", () => {
  it("срок: минута, ½Cor.b мин на Стадии 3, Cor.b мин на 4+", () => {
    expect(thirstUnnaturalSeconds(1, 5)).toBe(60);
    expect(thirstUnnaturalSeconds(3, 5)).toBe(180);
    expect(thirstUnnaturalSeconds(4, 5)).toBe(300);
  });
  it("Стадия 1: +1 до +2 в каждой, срок истекает", () => {
    let f = {};
    for (let i = 0; i < 2; i++) f = thirstUnnaturalRaise(f, "s", { stage: 1, now: 0, seconds: 60 }).flag;
    expect(thirstUnnaturalBonus(f, "s", 10)).toBe(2);
    expect(thirstUnnaturalRaise(f, "s", { stage: 1, now: 10 }).ok).toBe(false);
    expect(thirstUnnaturalBonus(f, "s", 61)).toBe(0);
  });
  it("Стадия 3: одна характеристика до +3, вторая — только до +2", () => {
    let f = {};
    for (let i = 0; i < 3; i++) f = thirstUnnaturalRaise(f, "t", { stage: 3, now: 0, seconds: 999 }).flag;
    expect(thirstUnnaturalBonus(f, "t", 1)).toBe(3);
    for (let i = 0; i < 2; i++) f = thirstUnnaturalRaise(f, "a", { stage: 3, now: 0, seconds: 999 }).flag;
    expect(thirstUnnaturalRaise(f, "a", { stage: 3, now: 0 }).ok).toBe(false);
    expect(thirstUnnaturalBonus(thirstUnnaturalDrop(f, "t", 1), "t", 1)).toBe(2);
  });
  it("без Стадии и не S/T/A — нельзя", () => {
    expect(thirstUnnaturalRaise({}, "s", { stage: 0 }).ok).toBe(false);
    expect(thirstUnnaturalRaise({}, "wp", { stage: 2 }).ok).toBe(false);
  });
});

import { thirstUnnaturalPruned } from "../../module/rules/vampire-thirst.mjs";
describe("снятие истёкшего Unnatural", () => {
  it("живое остаётся, истёкшее уходит, пусто — null, без изменений — та же ссылка", () => {
    const f = { s: { n: 1, until: 50 }, t: { n: 2, until: 200 } };
    expect(thirstUnnaturalPruned(f, 100)).toEqual({ t: { n: 2, until: 200 } });
    expect(thirstUnnaturalPruned(f, 300)).toBeNull();
    expect(thirstUnnaturalPruned(f, 10)).toBe(f);
  });
});

import { bloodSlaveAbilities, fiendObedienceRounds } from "../../module/rules/vampire-thirst.mjs";
describe("Рабы Крови и Твари Ночи (596-r5)", () => {
  it("Рабы — со Стадии 3, Твари — с 4 (ритуалом), на 5 — полным действием", () => {
    expect(bloodSlaveAbilities(2)).toMatchObject({ enslave: false, fiend: false });
    expect(bloodSlaveAbilities(3)).toMatchObject({ enslave: true, fiend: false });
    expect(bloodSlaveAbilities(4).fiendAction).toMatch(/ритуал/);
    expect(bloodSlaveAbilities(5).fiendAction).toMatch(/полное/);
  });
  it("послушание свежей Твари — ½Inf.b окр.▲", () => expect(fiendObedienceRounds(5)).toBe(3));
});
