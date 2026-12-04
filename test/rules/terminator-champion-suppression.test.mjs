// test/rules/terminator-champion-suppression.test.mjs
// Чемпион-Терминатор без Терминаторской брони (core-13 п.2, вопрос 33):
// гаснут прибавки Архетипа и 8 Дополнительных Талантов.
import { describe, it, expect } from "vitest";
import { suppressedArchetypes, itemShouldBeSuppressed, TERMINATOR_CHAMPION } from "../../module/rules/archetype-suppression.mjs";

const champ = { type: "eliteArchetype", name: TERMINATOR_CHAMPION };
const anointed = { type: "talent", name: "Anointed / Помазанник", system: {} };
const armour = equipped => ({ type: "armor", name: "Mk IV Tartaros", system: { equipped } });
const actor = (...items) => ({ system: {}, items });

describe("Чемпион-Терминатор", () => {
  it("без брони — Архетип, его Таланты и прибавки погашены", () => {
    const a = actor(champ, anointed, armour(false));
    expect(suppressedArchetypes(a).has(TERMINATOR_CHAMPION)).toBe(true);
    expect(itemShouldBeSuppressed(a, anointed)).toBe(true);
    expect(itemShouldBeSuppressed(a, champ)).toBe(true);
  });
  it("в броне — всё работает", () => {
    const a = actor(champ, anointed, armour(true));
    expect(suppressedArchetypes(a).has(TERMINATOR_CHAMPION)).toBe(false);
    expect(itemShouldBeSuppressed(a, anointed)).toBe(false);
  });
  it("без Архетипа — не трогаем", () => {
    expect(suppressedArchetypes(actor(anointed)).has(TERMINATOR_CHAMPION)).toBe(false);
  });
});

// core-13 п.6: Избранное Пламя игнорирует Daemonic.
import { bypassesDaemonic } from "../../module/rules/daemonic-bypass.mjs";
describe("Избранное Пламя", () => {
  const flame = active => ({ type: "talent", name: "Chosen Flame / Избранное Пламя", system: {}, flags: { "warhammer-dbc": active ? { activated: { combatId: "" } } : {} } });
  const sword = { system: { weaponClass: "melee", weaponProps: [] }, getFlag: () => undefined };
  it("включено — рукопашное оружие игнорирует Daemonic", () => {
    expect(bypassesDaemonic({ weapon: sword, attacker: { items: [flame(true)] } })).toBe(true);
  });
  it("выключено — нет", () => {
    expect(bypassesDaemonic({ weapon: sword, attacker: { items: [flame(false)] } })).toBe(false);
  });
});
