// test/rules/gear-c3b-psychic.test.mjs — психическое снаряжение С-3б (core стр. 243).
import { describe, it, expect } from "vitest";
import {
  coldfireHeartOf, coldfireReplaceMax, coldfireDisruptors, coldfireEpr, leadCageFocused, leadCagePhen,
  sparkFor, sparkFlameProps, sparkCost, vortexPlan, namtharDamage, cooldownClearPatch, nightmarescopeMod, nightmarescopeRules,
  nightmarescopeMarksAdd
} from "../../module/rules/psychic-gear.mjs";
import { focusQualityEffect } from "../../module/rules/psy-focus.mjs";
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";

const NS = "warhammer-dbc";
const item = (flag, quality = "common", extra = {}) => ({ name: flag, system: { quality, ...extra }, flags: { [NS]: { [flag]: true } } });
const who = (patron, items = []) => ({ name: patron || "смертный", system: { alignment: patron ? "heretic" : "loyalist", patronGod: patron }, items });

describe("Сердце Холодного Пламени", () => {
  it("у нурглита не действует; замен 1, Good/Best — 3", () => {
    expect(coldfireHeartOf(who("nurgle", [item("coldfireHeart")]))).toBe(null);
    expect(coldfireHeartOf(who("khorne", [item("coldfireHeart")]))).toBeTruthy();
    expect(coldfireReplaceMax(item("coldfireHeart", "poor"))).toBe(1);
    expect(coldfireReplaceMax(item("coldfireHeart", "good"))).toBe(3);
  });
  it("помеха — только тзинчит с Сердцем в 50 м, не сам кастер", () => {
    const caster = who("tzeentch", [item("coldfireHeart")]);
    const tz = who("tzeentch", [item("coldfireHeart")]);
    const kh = who("khorne", [item("coldfireHeart")]);
    const got = coldfireDisruptors(caster, [{ actor: tz, distance: 50 }, { actor: tz, distance: 51 }, { actor: kh, distance: 5 }, { actor: caster, distance: 0 }]);
    expect(got).toHaveLength(1);
    expect(got[0].distance).toBe(50);
  });
  it("Провалы снимают эPR, до нуля — сила аннулирована", () => {
    expect(coldfireEpr(4, 2)).toBe(2);
    expect(coldfireEpr(2, 3)).toBe(0);
  });
});

describe("Свинцовая Клеть", () => {
  it("психофокус Good.Q с резонансом при любом своём Качестве; Good/Best — без штрафа крит. провала", () => {
    const actor = { system: { psyker: { focusItemId: "c", focusResonance: "pyromancy" } }, items: { get: () => cage } };
    const power = { system: { discipline: "pyromancy" } };
    let cage = item("leadCage", "poor");
    expect(focusQualityEffect(actor, power)).toMatchObject({ bonus: 5, ignoresCritFail: false });
    cage = item("leadCage", "good");
    expect(focusQualityEffect(actor, power)).toMatchObject({ bonus: 5, ignoresCritFail: true });
  });
  it("только через Клеть как психофокус: положительные посторонние бонусы к Феноменам не действуют", () => {
    expect(leadCageFocused(item("leadCage"), { focusTest: true })).toBe(true);
    expect(leadCageFocused(item("leadCage"), { focusTest: false })).toBe(false);
    expect(leadCagePhen(30, true)).toBe(0);
    expect(leadCagePhen(-10, true)).toBe(-10);
    expect(leadCagePhen(30, false)).toBe(30);
  });
});

describe("Искра Ненависти", () => {
  it("только Пиромантия: Flame → 2d10, по псайкеру 3d10", () => {
    const a = who("khorne", [item("sparkOfHatred")]);
    expect(sparkFor(a, { system: { discipline: "telepathy" } })).toBe(null);
    expect(sparkFor(a, { system: { discipline: "pyromancy" } })).toBeTruthy();
    expect(sparkFlameProps([{ key: "flame" }, { key: "blast", rating: 3 }])).toEqual([{ key: "flame", rating: "2d10" }, { key: "blast", rating: 3 }]);
    expect(sparkFlameProps([{ key: "flame", rating: "1d5" }], { psykerTarget: true })[0].rating).toBe("3d10");
  });
  it("цена: Common/Poor — урон, Good — тест, Best — нет", () => {
    expect(sparkCost(item("sparkOfHatred"))).toBe("hit");
    expect(sparkCost(item("sparkOfHatred", "good"))).toBe("test");
    expect(sparkCost(item("sparkOfHatred", "best"))).toBe("none");
  });
});

describe("Вихревая Подвеска, Шип Намтар, Кошмароскоп", () => {
  it("Подвеска: W−20 на ½W м; Good W−15 на W м; Best W−10", () => {
    expect(vortexPlan(item("vortexPendant"), 45)).toEqual({ mod: -20, radius: 22 });
    expect(vortexPlan(item("vortexPendant", "good"), 45)).toEqual({ mod: -15, radius: 45 });
    expect(vortexPlan(item("vortexPendant", "best"), 45)).toEqual({ mod: -10, radius: 45 });
  });
  it("Шип: урон в Т по Качеству", () => {
    expect(namtharDamage(item("namtharThorn"))).toEqual({ target: "1d5", self: "1d5" });
    expect(namtharDamage(item("namtharThorn"), { self: true })).toEqual({ target: null, self: "2d5" });
    expect(namtharDamage(item("namtharThorn", "poor"))).toEqual({ target: "1d10", self: "1d10" });
    expect(namtharDamage(item("namtharThorn", "good"))).toEqual({ target: "1d5", self: "1" });
    expect(namtharDamage(item("namtharThorn", "good"), { self: true }).self).toBe("1d5+1");
    expect(namtharDamage(item("namtharThorn", "best"))).toEqual({ target: "1d5", self: "" });
  });
  it("Шип снимает usageLimits и троттлинг кнопок Механики", () => {
    const doc = { flags: { [NS]: { usageLimits: { a: { count: 1 } }, "mechScript-x1": { used: true }, other: 1 } } };
    expect(cooldownClearPatch(doc)).toEqual({ [`flags.${NS}.-=usageLimits`]: null, [`flags.${NS}.-=mechScript-x1`]: null });
    expect(cooldownClearPatch({ flags: {} })).toEqual({});
  });
  it("Кошмароскоп: модификатор активации и штраф жертве против носителя", () => {
    expect(nightmarescopeMod(item("nightmarescope", "best"))).toBe(10);
    const victim = { uuid: "Actor.v" };
    const holder = { name: "Носитель" };
    const r = nightmarescopeRules(victim, holder, { "Actor.v": 6 });
    expect(r[0].effects[0]).toMatchObject({ target: "psychicMind", value: -6, auto: true });
    // социальный — галочкой: область social ловит и собственные попытки жертвы (ревью #24)
    expect(r[0].effects[1]).toMatchObject({ target: "social", value: -6 });
    expect(r[0].effects[1].auto).toBeFalsy();
    expect(nightmarescopeRules({ uuid: "Actor.x" }, holder, { "Actor.v": 6 })).toEqual([]);
  });
  it("Кошмароскоп: метки — список, uuid с точкой не раскладывается вложенно (возврат QA #24)", () => {
    const victim = { uuid: "Scene.s.Token.t.Actor.v" };
    let marks = nightmarescopeMarksAdd(undefined, victim.uuid, 6);
    expect(marks).toEqual([{ uuid: victim.uuid, value: 6 }]);
    marks = nightmarescopeMarksAdd(marks, "Actor.w", 3);
    marks = nightmarescopeMarksAdd(marks, victim.uuid, 9);
    expect(marks).toHaveLength(2);
    expect(nightmarescopeRules(victim, { name: "Н" }, marks)[0].effects[0].value).toBe(-9);
    // Старая плоская форма не теряется.
    expect(nightmarescopeMarksAdd({ "Actor.v": 6 }, "Actor.w", 3)).toEqual([{ uuid: "Actor.w", value: 3 }]);
  });
  it("ГМ-релей: Шип и Подвеска только у носителя предмета", () => {
    const own = { initiatorOwned: true };
    expect(checkTargetWrite({ kind: "namtharThorn" }, { ...own, initiator: { items: [item("namtharThorn")] } }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "namtharThorn" }, { ...own, initiator: { items: [] } }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "vortexDispel", itemId: "abcdefghijklmnop" }, { ...own, initiator: { items: [item("vortexPendant")] } }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "vortexDispel", itemId: "bad" }, { ...own, initiator: { items: [item("vortexPendant")] } }).ok).toBe(false);
  });
});
