// test/rules/tech-iron.test.mjs
//
// core-7 п.2: Железо Техночуда (книга стр. 368, решение Сергея 23).

import { describe, it, expect } from "vitest";
import { parseIron, checkIron, ironAdjustedInt, ironQuality } from "../../module/rules/tech-iron.mjs";

const implant = (name, quality = "common", ironFocus = false) => ({ name, type: "implant", system: { quality, ironFocus } });
const actorWith = (...items) => ({ items });

describe("разбор строки Железа", () => {
  it("запятая — всё нужно, «или» — одно из, мехадендриты — счёт", () => {
    expect(parseIron("Ferric Lure Implants, Luminen Capacitors").map(r => r.any)).toEqual([["Ferric Lure Implants"], ["Luminen Capacitors"]]);
    expect(parseIron("Medicae MCD или Technical MCD")[0].any).toEqual(["Medicae Mechadendrite", "Technical Mechadendrite"]);
    expect(parseIron("4+ мехадендрита (кроме Оптических)")[0]).toMatchObject({ mechadendrites: 4, noOptical: true });
    expect(parseIron("")).toEqual([]);
  });
});

describe("проверка Железа", () => {
  it("нет предмета — отказ с названием", () => {
    expect(checkIron(actorWith(), "Luminen Capacitors")).toMatchObject({ ok: false, missing: ["Luminen Capacitors"] });
  });
  it("Технофокус Good.Q — +5", () => {
    const r = checkIron(actorWith(implant("Luminen Capacitors / Люминен-Конденсаторы", "good", true)), "Luminen Capacitors");
    expect(r).toMatchObject({ ok: true, quality: "good", mod: 5 });
  });
  it("обычный имплант (не Технофокус) годится, но без бонуса Качества", () => {
    const r = checkIron(actorWith(implant("Noospheric Uplink / Ноосферный Аплинк", "best")), "Noospheric Uplink");
    expect(r).toMatchObject({ ok: true, mod: 0 });
  });
  it("оружие годится Железом (Топор Омниссии)", () => {
    const axe = { name: "Omnissiah Axe / Топор Омниссии", type: "weapon", system: {} };
    expect(checkIron(actorWith(axe), "Omnissiah Axe").ok).toBe(true);
  });
  it("имя целиком, не подстрокой: «Axe» не находит Топор Омниссии", () => {
    const axe = { name: "Omnissiah Axe / Топор Омниссии", type: "weapon", system: {} };
    expect(checkIron(actorWith(axe), "Axe").ok).toBe(false);
  });
  it("несколько Железа — наихудшее Качество", () => {
    const r = checkIron(actorWith(implant("Ferric Lure Implants", "best", true), implant("Luminen Capacitors", "poor", true)),
      "Ferric Lure Implants, Luminen Capacitors");
    expect(r).toMatchObject({ ok: true, quality: "poor", mod: -10 });
  });
  it("книжное «Noospheric Emitter» находит предмет «Noospheric Emitters»", () => {
    expect(checkIron(actorWith(implant("Noospheric Emitters / Ноосферные Эмиттеры")), "Noospheric Emitter").ok).toBe(true);
  });
  it("мехадендриты: считаются, Оптические исключаются по требованию", () => {
    const m = n => implant(`${n} Mechadendrite`);
    const four = actorWith(m("Ballistic"), m("Manipulator"), m("Medicae"), m("Optical"));
    expect(checkIron(four, "2+ мехадендрита").ok).toBe(true);
    expect(checkIron(four, "4+ мехадендрита (кроме Оптических)").ok).toBe(false);
    expect(checkIron(actorWith(m("Ballistic"), m("Manipulator"), m("Medicae"), m("Technical")), "4+ мехадендрита (кроме Оптических)").ok).toBe(true);
  });
  it("Технофокус узнаётся и по записи implantMech (без поля ironFocus)", () => {
    expect(ironQuality(implant("Luminen Capacitors / Люминен-Конденсаторы", "best"))).toBe("best");
  });
});

describe("Качество Железа ложится на I", () => {
  it("Good +5 при I 47: I 52, I.b 5", () => {
    expect(ironAdjustedInt({ total: 47, bonus: 4 }, 5)).toMatchObject({ total: 52, bonus: 5 });
  });
  it("прочие прибавки к I.b сохраняются (Unnatural)", () => {
    expect(ironAdjustedInt({ total: 47, bonus: 6 }, -10)).toMatchObject({ total: 37, bonus: 5 });
  });
  it("без модификатора — как есть", () => {
    expect(ironAdjustedInt({ total: 47, bonus: 4 }, 0)).toMatchObject({ total: 47, bonus: 4 });
  });
});
