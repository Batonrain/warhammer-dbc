// Ускорение мысли Когитора (595-r8): штраф до конца своего Хода.
import { describe, it, expect } from "vitest";
import { cogitorAccelRules, cogitorAccelMark, cogitorAccelPenalty } from "../../module/rules/cogitor-accel.mjs";

const combat = { started: true, id: "c", round: 2, turn: 1 };
const actor = mark => ({ flags: { "warhammer-dbc": { cogitorAccel: mark } } });
const val = (a, ctx, cb = combat) => cogitorAccelRules(a, ctx, cb)[0]?.effects[0].value ?? 0;

describe("Ускорение мысли", () => {
  const a = actor(cogitorAccelMark(1, combat));
  it("Стадия 1: ментальные −20, прочие −10; Стадия 5 — без штрафа", () => {
    expect(cogitorAccelPenalty(1)).toEqual({ mental: -20, other: -10 });
    expect(cogitorAccelPenalty(5)).toEqual({ mental: 0, other: 0 });
  });
  it("ментальное (I, психосила) −20; атака и тест S −10", () => {
    expect(val(a, { kind: "skill", skill: "logic", char: "int" })).toBe(-20);
    expect(val(a, { kind: "power", char: "wp" })).toBe(-20);
    expect(val(a, { kind: "attack", char: "bs" })).toBe(-10);
    expect(val(a, { kind: "char", char: "s" })).toBe(-10);
  });
  it("Реакции, Состязание и Инициатива — без штрафа", () => {
    expect(val(a, { kind: "skill", skill: "dodge", char: "ag" })).toBe(0);
    expect(val(a, { kind: "skill", skill: "parry", char: "ws" })).toBe(0);
    expect(val(a, { kind: "char", char: "s", contest: true })).toBe(0);
    expect(val(a, { kind: "initiative" })).toBe(0);
  });
  it("следующий Ход или другой бой — штрафа нет; вне боя метка не ставится", () => {
    expect(val(a, { kind: "char", char: "s" }, { ...combat, turn: 2 })).toBe(0);
    expect(val(a, { kind: "char", char: "s" }, { ...combat, id: "x" })).toBe(0);
    expect(cogitorAccelMark(1, null)).toBeNull();
  });
});
