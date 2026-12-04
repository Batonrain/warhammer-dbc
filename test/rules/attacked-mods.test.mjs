// test/rules/attacked-mods.test.mjs — штраф атакующему от защиты цели (пачка Ж).
import { describe, it, expect } from "vitest";
import { attackedModRules, attackedModsOf } from "../../module/rules/attacked-mods.mjs";
import { rollModsFromRules } from "../../module/rules/resolve-test.mjs";
import { mechFormulaTotalSafe } from "../../module/rules/mech-formula.mjs";
import { TECH_IMPERATIVES } from "../../module/constants/tech-imperatives.mjs";

const veil = { name: "Holographic Veil", flags: { "warhammer-dbc": { attackedMods: { ranged: "-(int*3)", melee: "-(int*2)", label: "Голографическая Вуаль" } } } };
const evalI = ib => (_i, f) => mechFormulaTotalSafe(String(f), { int: ib });

describe("Голографическая Вуаль и Саванпсалм", () => {
  it("Вуаль: формулы от I.b цели; неактивное чудо — ничего", () => {
    expect(attackedModsOf({ items: [veil] }, { evalFormula: evalI(4) })).toEqual([{ label: "Голографическая Вуаль", ranged: -12, melee: -8 }]);
    expect(attackedModsOf({ items: [veil] }, { isActive: () => false })).toEqual([]);
  });
  it("Саванпсалм — из Императива цели", () => {
    const im = { label: "Саванпсалм", attackedMods: TECH_IMPERATIVES.Shroudpsalm.attackedMods };
    expect(attackedModsOf({ items: [] }, { imperative: im })).toEqual([{ label: "Саванпсалм", ranged: -20, melee: -10 }]);
  });
  it("стрелковая атака: −12 сам, удвоение галочкой; рукопашной стрелковый штраф не достаётся", () => {
    const rules = attackedModRules([{ label: "Вуаль", ranged: -12, melee: -8 }], "Жрец");
    const ctx = { kind: "attack", isMelee: false };
    expect(rollModsFromRules(rules, ctx, { auto: true }).map(m => m.value)).toEqual([-12]);
    expect(rollModsFromRules(rules, ctx).map(m => m.value)).toEqual([-12]);
    expect(rollModsFromRules(rules, { kind: "attack", isMelee: true }, { auto: true }).map(m => m.value)).toEqual([-8]);
  });
});

import { imperativeRules } from "../../module/rules/imperative-effects.mjs";
describe("Императивы пачки Ж: эффекты правил на цели", () => {
  it("Благословение Омниссии — переброс стрельбы; без rules — как раньше", () => {
    const carrier = b => ({ items: [{ getFlag: (ns, k) => k === "imperativeCarrier" ? true : k === "imperativeBonuses" ? b : null }] });
    const rules = imperativeRules(carrier({ label: "Благословение Омниссии", rules: TECH_IMPERATIVES["Benediction of the Omnissiah"].rules }));
    expect(rules.flatMap(r => r.effects).map(e => [e.kind, e.target])).toEqual([["rollMode", "weapon:ranged"]]);
    expect(imperativeRules(carrier({ label: "X", testMods: { bs: 30 } })).length).toBe(1);
    expect(imperativeRules(carrier(null))).toEqual([]);
  });
});

describe("снаряжение цели (С-3, core стр. 243)", () => {
  it("Аметист Искажения: психотест по носителю −15, по Качеству −20/−25", () => {
    const amethyst = q => ({ name: "Аметист", system: { quality: q }, flags: { "warhammer-dbc": { attackedMods:
      { label: "Аметист Искажения", power: -15, byQuality: { good: { power: -20 }, best: { power: -25 } } } } } });
    expect(attackedModsOf({ items: [amethyst("common")] })[0].power).toBe(-15);
    expect(attackedModsOf({ items: [amethyst("best")] })[0].power).toBe(-25);
    const [rule] = attackedModRules(attackedModsOf({ items: [amethyst("good")] }), "Носитель", { kind: "power" });
    expect(rule.effects[0]).toMatchObject({ target: "power", value: -20, auto: true });
    // Обычная атака по носителю аметистом не штрафуется.
    expect(attackedModRules(attackedModsOf({ items: [amethyst("good")] }))).toEqual([]);
  });

  it("Хамелеолиновый Плащ: −30 стрелковым галочкой с условием, без удвоения Избирательной", () => {
    const cloak = { name: "Плащ", system: { quality: "common" }, flags: { "warhammer-dbc": { attackedMods:
      { label: "Хамелеолиновый Плащ", ranged: -30, calledDouble: false, ask: "не двигался", byQuality: { poor: { ranged: 0 } } } } } };
    const rules = attackedModRules(attackedModsOf({ items: [cloak] }));
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0].auto).toBeUndefined();
    expect(rules[0].effects[0]).toMatchObject({ target: "weapon:ranged", value: -30 });
    expect(attackedModRules(attackedModsOf({ items: [{ ...cloak, system: { quality: "poor" } }] }))).toEqual([]);
  });
});
