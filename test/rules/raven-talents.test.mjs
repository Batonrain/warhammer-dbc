// Ворон: Стойки Обмана, Ложный Клинок, Рычаг, Подножка, Пропустить (21.11.2026).
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import {
  ravenStancesOf, maxRavenStances, doppelOutnumberWeight, superiorityDice,
  ravenContestOptions, ravenResistOptions, tripApplies, ravenEvasionNotes, skillWithChar
} from "../../module/rules/raven-talents.mjs";
import { MELEE_CONTESTS } from "../../module/constants/combat.mjs";
import { sideValue, sideLabel } from "../../module/combat/opposed-contest.mjs";

const it_ = (type, name) => ({ type, name });
const raven = (items = [], extra = {}) => ({
  items: [it_("trait", "Stances of Deceit / Стойки Обмана"), ...items],
  system: { characteristics: { ws: { total: 52, bonus: 5 }, s: { total: 30 }, fel: { total: 40 } },
            skills: { deceive: { rank: "trained" }, athletics: { rank: "knows" } } },
  flags: { "warhammer-dbc": extra }
});

describe("Стойки Обмана", () => {
  it("одна Стойка, с Акупунктурой — две", () => {
    const a = raven([], { ravenStances: ["doppel", "superiority"] });
    expect(maxRavenStances(a)).toBe(1);
    expect(ravenStancesOf(a)).toEqual(["doppel"]);
    const b = raven([it_("talent", "Acupuncture / Акупунктура")], { ravenStances: ["doppel", "superiority"] });
    expect(ravenStancesOf(b)).toEqual(["doppel", "superiority"]);
  });
  it("Двойник: ⌊(WS.b+1)/3⌋, не меньше 1", () => {
    expect(doppelOutnumberWeight(raven([], { ravenStances: ["doppel"] }))).toBe(2);
    expect(doppelOutnumberWeight(raven([], { ravenStances: ["thief"] }))).toBe(1);
  });
  it("Превосходство: 2d10 только рукопашной по лежащему", () => {
    const a = raven([], { ravenStances: ["superiority"] });
    expect(superiorityDice(a, { isMelee: true, targetProne: true })).toBe("2d10");
    expect(superiorityDice(a, { isMelee: true, targetProne: false })).toBe("");
    expect(superiorityDice(a, { isMelee: false, targetProne: true })).toBe("");
  });
});

describe("Ложный Клинок и Рычаг", () => {
  it("Deceive(WS) = WS + Ранг Deceive", () => {
    expect(skillWithChar(raven(), "deceive", "ws")).toBe(62);
  });
  it("Финт: вариант Deceive(WS), сопротивление WS", () => {
    const a = raven([it_("trait", "False Blade / Ложный Клинок")]);
    const opts = ravenContestOptions(a, MELEE_CONTESTS.feint);
    expect(opts).toHaveLength(1);
    expect(opts[0]).toMatchObject({ skillKey: "deceive", charKey: "ws", value: 62, resist: [{ char: "ws" }] });
    expect(ravenContestOptions(a, MELEE_CONTESTS.knockdown)).toHaveLength(0);
  });
  it("Рычаг: в Повалить три варианта", () => {
    const a = raven([it_("talent", "Leverage / Рычаг")]);
    expect(ravenContestOptions(a, MELEE_CONTESTS.knockdown).map(o => o.label)).toHaveLength(3);
  });
  it("в защите — добавочные варианты", () => {
    const fb = raven([it_("trait", "False Blade / Ложный Клинок")]);
    expect(ravenResistOptions(fb, [{ skill: "", char: "ws" }])).toEqual([{ skill: "deceive", char: "ws", mod: 0 }]);
    const lev = raven([it_("talent", "Leverage / Рычаг")]);
    expect(ravenResistOptions(lev, [{ skill: "athletics", char: "" }])).toHaveLength(3);
    expect(ravenResistOptions(raven(), [{ skill: "", char: "ws" }])).toEqual([]);
  });
  it("сторона «Навык(Характеристика)» считается и подписывается", () => {
    const a = raven();
    expect(sideValue(a, { skill: "deceive", char: "ws" })).toBe(62);
    expect(sideLabel({ skill: "deceive", char: "ws" })).toBe("Deceive(WS)");
  });
});

describe("Подножка и Пропустить", () => {
  const trip = raven([it_("talent", "Trip / Подножка")]);
  it("перевес 5+ в WS против Размера до 1", () => {
    expect(tripApplies(trip, { side: { char: "ws" }, margin: 5, targetSize: 0 })).toBe(true);
    expect(tripApplies(trip, { side: { skill: "deceive", char: "ws" }, margin: 6, targetSize: 1 })).toBe(true);
    expect(tripApplies(trip, { side: { char: "ws" }, margin: 4, targetSize: 0 })).toBe(false);
    expect(tripApplies(trip, { side: { char: "ws" }, margin: 5, targetSize: 2 })).toBe(false);
    expect(tripApplies(trip, { side: { skill: "athletics" }, margin: 9, targetSize: 0 })).toBe(false);
    expect(tripApplies(raven(), { side: { char: "ws" }, margin: 9, targetSize: 0 })).toBe(false);
  });
  it("строка Пропустить — Избегание рукопашной на 5+", () => {
    const a = raven([it_("talent", "Pass By / Пропустить")]);
    expect(ravenEvasionNotes(a, { passed: true, deg: 5, isMelee: true })).toHaveLength(1);
    expect(ravenEvasionNotes(a, { passed: true, deg: 4, isMelee: true })).toHaveLength(0);
    expect(ravenEvasionNotes(a, { passed: true, deg: 6, isMelee: false })).toHaveLength(0);
  });
});

// Разведка п.6: Пропустить переставляет атакующего за спину Ворона.
describe("Пропустить: куда встаёт атакующий", () => {
  const grid = { size: 100, distance: 1 };
  it("зеркально через центр Ворона, спиной к нему", async () => {
    const { passByDestination } = await import("../../module/rules/raven-talents.mjs");
    // Ворон в (500,500), атакующий слева вплотную → встаёт справа и смотрит на восток (rotation 270).
    expect(passByDestination({ x: 500, y: 500 }, { x: 400, y: 500 }, grid)).toEqual({ x: 600, y: 500, rotation: 270 });
    // Атакующий сверху → снизу, смотрит на юг (rotation 0).
    expect(passByDestination({ x: 500, y: 500 }, { x: 500, y: 400 }, grid)).toEqual({ x: 500, y: 600, rotation: 0 });
  });

  it("ГМ ставит токен сам по токенам сцены; клиентская точка не принимается", async () => {
    const { performPassByMove } = await import("../../module/combat/raven.mjs");
    const { checkTargetWrite } = await import("../../module/combat/gm-relay.mjs");
    const ravenActor = { uuid: "Actor.raven", id: "raven", items: [it_("talent", "Pass By / Пропустить")] };
    const foe = { uuid: "Actor.foe", id: "foe" };
    const moves = [], updates = [];
    const ravenTok = { x: 500, y: 500, actor: ravenActor };
    const foeTok = { uuid: "T", x: 400, y: 500, actor: foe, move: async m => { moves.push(m); return true; }, update: async u => { updates.push(u); } };
    const scene = { grid, tokens: [ravenTok, foeTok] };
    foeTok.parent = scene;
    const saved = globalThis.fromUuid;
    globalThis.fromUuid = async () => foeTok;
    try { await performPassByMove(foe, { kind: "passByMove", tokenUuid: "T" }, ravenActor); } finally { globalThis.fromUuid = saved; }
    expect(moves).toEqual([expect.objectContaining({ x: 600, y: 500 })]);
    expect(updates).toEqual([{ rotation: 270 }]);
    const op = { kind: "passByMove", tokenUuid: "T" };
    expect((await checkTargetWrite(op, { initiatorOwned: true, initiator: ravenActor, target: foe })).ok).toBe(true);
    expect((await checkTargetWrite({ ...op, x: 9999 }, { initiatorOwned: true, initiator: ravenActor, target: foe })).ok).toBe(false);
    expect((await checkTargetWrite(op, { initiatorOwned: true, initiator: { items: [] }, target: foe })).ok).toBe(false);
  });

  it("атакующий не в контакте с Вороном — токен не двигается (нельзя перебросить через полкарты)", async () => {
    const { performPassByMove } = await import("../../module/combat/raven.mjs");
    const ravenActor = { uuid: "Actor.raven", id: "raven" };
    const foe = { uuid: "Actor.foe", id: "foe" };
    const moves = [];
    const foeTok = { uuid: "T", x: 100, y: 500, actor: foe, move: async m => { moves.push(m); return true; }, update: async () => {} };
    const scene = { grid, tokens: [{ x: 500, y: 500, actor: ravenActor }, foeTok] };
    foeTok.parent = scene;
    const saved = globalThis.fromUuid;
    globalThis.fromUuid = async () => foeTok;
    try { expect(await performPassByMove(foe, { kind: "passByMove", tokenUuid: "T" }, ravenActor)).toBeNull(); }
    finally { globalThis.fromUuid = saved; }
    expect(moves).toEqual([]);
  });
});
