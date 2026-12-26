// test/rules/imperative-effects.test.mjs
//
// core-7 п.6: простые Императивы — Защитник, Завоеватель, Оплот, Агрессор.

import { describe, it, expect } from "vitest";
import { highTechArmourAp, imperativeTargetChanges, imperativeRules } from "../../module/rules/imperative-effects.mjs";
import { findTechImperative } from "../../module/constants/tech-imperatives.mjs";

const armor = (ap, { primitive = false, equipped = true } = {}) => ({ type: "armor",
  system: { equipped, stored: false, properties: primitive ? ["primitive"] : [], head: ap, body: ap, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 } });
const target = (items, spd = 4) => ({ items, system: { movement: { halfMove: spd } } });
const byKey = ch => Object.fromEntries(ch.map(c => [c.key, Number(c.value)]));
const imp = en => findTechImperative({ name: `${en} / x` });

describe("числа Императивов по книге", () => {
  it("Защитник и Завоеватель — ±30 BS/WS", () => {
    expect(imp("Protector Imperative").testMods).toEqual({ bs: 30, ws: -30 });
    expect(imp("Conqueror Imperative").testMods).toEqual({ ws: 30, bs: -30 });
  });
});

describe("AP высокотехнологичной брони и SPD", () => {
  it("примитивная и снятая броня не считаются", () => {
    expect(highTechArmourAp(target([armor(5, { primitive: true }), armor(7, { equipped: false })])).head).toBe(0);
    expect(highTechArmourAp(target([armor(5)])).head).toBe(5);
  });
  it("Оплот: +4 AP там, где есть высокотех. броня; SPD −3 до минимума 1", () => {
    const ch = byKey(imperativeTargetChanges(target([armor(5)], 3), imp("Bulwark Imperative")));
    expect(ch["system.armorBonus.head"]).toBe(4);
    expect(ch["system.armorBonus.leftArm"]).toBeUndefined();
    expect(ch["system.movement.spdBonus"]).toBe(-2);
  });
  it("Агрессор: SPD +3; AP −4 до минимума 1", () => {
    const ch = byKey(imperativeTargetChanges(target([armor(3)]), imp("Aggressor Imperative")));
    expect(ch["system.movement.spdBonus"]).toBe(3);
    expect(ch["system.armorBonus.head"]).toBe(-2);
  });
  it("Оплот: минимум 1 считается от настоящего SPD, а не от Полудвижения с множителем (аудит 24)", () => {
    const t = { items: [], system: { movement: { halfMove: 6, spdNow: 3 } } };   // Почитатели Танца: SPD 3 → Полудвижение 6
    expect(byKey(imperativeTargetChanges(t, imp("Bulwark Imperative")))["system.movement.spdBonus"]).toBe(-2);
  });
  it("без брони Оплот меняет только SPD", () => {
    expect(imperativeTargetChanges(target([], 1), imp("Bulwark Imperative"))).toEqual([]);
  });
});

describe("правила тестов от носителя Императива", () => {
  const withCarrier = bonuses => ({ items: [{ getFlag: (s, k) => k === "imperativeCarrier" ? true : k === "imperativeBonuses" ? bonuses : undefined }] });
  it("Защитник: +30 стрельбе и тестам BS, −30 рукопашной и тестам WS", () => {
    const rules = imperativeRules(withCarrier({ label: "Императив Защитника", testMods: { bs: 30, ws: -30 } }));
    const bs = rules.find(r => r.id === "imperative.bs").effects[0];
    expect(bs).toMatchObject({ kind: "rollBonus", value: 30, auto: true });
    expect(bs.target).toEqual(["basedon:bs", "weapon:ranged"]);
    expect(rules.find(r => r.id === "imperative.ws").effects[0].value).toBe(-30);
  });
  it("подпись без числа — значение окно показывает своей колонкой (Sahara task-37bf)", () => {
    const rules = imperativeRules(withCarrier({ label: "Императив Защитника", testMods: { bs: 30 } }));
    expect(rules[0].label).toBe("Императив Защитника: тесты BS");
  });
  it("без Императива или с Избеганием — правил нет", () => {
    expect(imperativeRules({ items: [] })).toEqual([]);
    expect(imperativeRules(withCarrier({ evasionBonus: 30 }))).toEqual([]);
  });
});

// Сквозной путь: источник правил «imperative» доходит до общего сбора модификаторов.
import "../../module/rules/sources.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";
describe("Императив Защитника в бросках", () => {
  const carrier = { type: "trait", name: "Императив: Защитник", system: {}, flags: {},
    getFlag: (s, k) => k === "imperativeCarrier" ? true : k === "imperativeBonuses" ? { label: "Императив Защитника", testMods: { bs: 30, ws: -30 } } : undefined };
  const a = { type: "character", items: [carrier], system: { characteristics: {}, skills: {}, conditions: {} }, getFlag: () => undefined, flags: {} };
  it("стрельба +30, рукопашная −30, тест WS −30", () => {
    expect(collectTestMods(a, { kind: "attack", isMelee: false }).total).toBe(30);
    expect(collectTestMods(a, { kind: "attack", isMelee: true }).total).toBe(-30);
    expect(collectTestMods(a, { kind: "char", char: "ws" }).total).toBe(-30);
  });
});

describe("Песнь Беспощадного Кулака (стр. 384, пачка Ж)", () => {
  it("+20 к S до вывода S.b (totalFx, initial) и Преимущество на тесты S", () => {
    const chant = imp("Chant of Remorseless Fist");
    const [c] = imperativeTargetChanges(target([]), chant);
    expect(c).toMatchObject({ key: "system.characteristics.s.totalFx", type: "add", value: "20", phase: "initial" });
    expect(chant.rules[0]).toMatchObject({ kind: "rollMode", target: "basedon:s", mode: "keepBest" });
  });
});
