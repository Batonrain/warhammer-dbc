// Хрустальный Шпиль (core стр. 261) — rules/crystal-spire.mjs, аура инструментов, релей.
import { describe, it, expect } from "vitest";
import { spireBonus, spireExplosion, spireActive } from "../../module/rules/crystal-spire.mjs";
import { toolAuraRules } from "../../module/rules/tool-auras.mjs";
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";

const spire = (on = true, broken = false) => ({ id: "s1", flags: { "warhammer-dbc": { crystalSpire: true, crystalSpireOn: on, crystalSpireBroken: broken } } });
const holder = items => ({ items: Object.assign(items, { get: id => items.find(i => i.id === id) }) });
const bonusOf = (rules, target) => rules.flatMap(r => r.effects).filter(e => e.target === target).reduce((n, e) => n + e.value, 0);

describe("Шпиль: правила", () => {
  it("+20 первый, +10 каждый следующий", () => {
    expect(spireBonus(0)).toBe(0);
    expect(spireBonus(1)).toBe(20);
    expect(spireBonus(3)).toBe(40);
  });
  it("взрыв растёт от других шпилей", () => {
    expect(spireExplosion(1)).toMatchObject({ damage: "1d10+5", pen: 5, blast: 10, concussive: 2 });
    expect(spireExplosion(3)).toMatchObject({ damage: "3d10+5", blast: 20 });
  });
  it("выключенный и разбитый не действуют", () => {
    expect(spireActive(spire())).toBe(true);
    expect(spireActive(spire(false))).toBe(false);
    expect(spireActive(spire(true, true))).toBe(false);
  });
});

describe("Шпиль: аура", () => {
  const me = holder([]);
  it("психотест и ритуал в 20 м — бонус, прочие тесты — нет", () => {
    const src = [{ actor: me, distance: 0 }, { actor: holder([spire()]), distance: 15 }, { actor: holder([spire()]), distance: 19 }];
    expect(bonusOf(toolAuraRules(me, src, { kind: "power" }), "power")).toBe(30);
    expect(bonusOf(toolAuraRules(me, src, { kind: "skill", ritual: true }), "ritual")).toBe(30);
    expect(toolAuraRules(me, src, { kind: "skill", char: "ag" })).toEqual([]);
  });
  it("дальше 20 м — нет", () => {
    expect(toolAuraRules(me, [{ actor: holder([spire()]), distance: 21 }], { kind: "power" })).toEqual([]);
  });
});

describe("Шпиль: релей разбития", () => {
  it("только включённый шпиль цели", () => {
    const ctx = target => ({ initiatorOwned: true, initiator: {}, target });
    expect(checkTargetWrite({ kind: "spireBreak", itemId: "s1" }, ctx(holder([spire()]))).ok).toBe(true);
    expect(checkTargetWrite({ kind: "spireBreak", itemId: "s1" }, ctx(holder([spire(false)]))).ok).toBe(false);
    expect(checkTargetWrite({ kind: "spireBreak", itemId: "zz" }, ctx(holder([spire()]))).ok).toBe(false);
    expect(checkTargetWrite({ kind: "spireBreak", itemId: "s1", x: 1 }, ctx(holder([spire()]))).ok).toBe(false);
  });
});
