// Большой список, 3б: Стадии Пакта Вампира и Когитора (core стр. 157–160).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { biteSources, biteStupor, battleFormCharBonus, vampirePsyRating, vampireFocusDisciplines, vampirePsyGate } from "../../module/rules/vampire-thirst.mjs";
import { cogitorStage, cogitorHaywireImmune, cogitorCarryMultiplier, cogitorFlameTriggers, cogitorPactRules, cogitorRestore,
  cogitorTurnsHalfIntoReaction } from "../../module/rules/cogitor-accel.mjs";
import { daemonicArmamentRatings, addArmamentProp } from "../../module/rules/daemonic-armament.mjs";
import { heartOfStoneKnown, heartOfStoneGuards } from "../../module/rules/pact-traits.mjs";
import { demonWeaponProps } from "../../module/constants/demon-weapon.mjs";
import { endSpiritLegacy } from "../../module/combat/revenant-pact.mjs";
import { dropWovenSustain } from "../../module/combat/pitati.mjs";
import { vampireSustainMark, vampireSustainExpired, vampireSustainTick } from "../../module/combat/vampire-sustain.mjs";

const talent = (name, flags = {}) => ({ type: "talent", name, system: {}, flags: { "warhammer-dbc": flags } });
const vamp = (stage, extra = []) => ({ flags: {}, system: {}, items: [{ type: "trait", name: "The Thirst / Жажда" },
  ...Array.from({ length: stage }, (_, i) => talent(`Pact Stage ${i + 1} / Стадия Пакта ${i + 1}`, i === 1 ? { activated: { at: 0 }, vampireFormChar: "ag" } : {})), ...extra] });
const cog = (stage, skills = {}) => ({ system: { characteristics: { int: { total: 50, bonus: 5 }, fel: { total: 30, bonus: 3 }, wp: { total: 40, bonus: 4 } }, skills },
  items: Array.from({ length: stage }, (_, i) => talent(`Cogitor Pact Stage ${i + 1} / Стадия Пакта ${i + 1} (Когитор)`)) });

describe("Вампир", () => {
  it("кровь: укус, со Стадии 4 когти, со Стадии 5 клинок; Ступор — только укус", () => {
    expect(biteSources(3)).toEqual(["bite"]);
    expect(biteSources(4)).toEqual(["bite", "claws"]);
    expect(biteSources(5)).toEqual(["bite", "claws", "blade"]);
    expect([biteStupor(0), biteStupor(1), biteStupor(5, "blade")]).toEqual([false, true, false]);
  });
  it("боевая форма Стадии 3: +10 выбранной, только включённая", () => {
    expect([battleFormCharBonus(vamp(3), "ag"), battleFormCharBonus(vamp(3), "s"), battleFormCharBonus(vamp(2), "ag")]).toEqual([10, 0, 0]);
  });
  it("бPR 3/4/5/6 со Стадии 2; Талант Пси-Рейтинг — своя природа", () => {
    expect([1, 2, 3, 4, 5].map(n => vampirePsyRating(vamp(n)))).toEqual([0, 3, 4, 5, 6]);
    expect(vampirePsyRating(vamp(3, [talent("Psy Rating / Пси-Рейтинг")]))).toBe(0);
    expect(vampireFocusDisciplines(vamp(3))).toContain("divination");
  });
  it("Путь Силы — со Стадии 4; Жажды не хватает — отказ", () => {
    expect(vampirePsyGate(vamp(3), { mPR: 2, path: "focus", thirst: 9 })).toMatch(/Стадии 4/);
    expect(vampirePsyGate(vamp(4), { mPR: 2, path: "focus", thirst: 9 })).toBe("");
    expect(vampirePsyGate(vamp(4), { mPR: 4, thirst: 3 })).toMatch(/Жажды 3/);
  });
});

describe("Когитор", () => {
  it("Стадии, Haywire, вес, пламя, Вдохновение", () => {
    expect(cogitorStage(cog(3))).toBe(3);
    expect(cogitorHaywireImmune(cog(1))).toBe(true);
    expect(cogitorHaywireImmune(cog(1), { sanctified: true })).toBe(false);
    expect([cogitorCarryMultiplier(cog(1)), cogitorCarryMultiplier(cog(2))]).toEqual([1, 2]);
    expect(cogitorFlameTriggers(cog(3), { netDamage: 2, damageType: "rending" })).toBe(true);
    expect(cogitorFlameTriggers(cog(3), { netDamage: 2, damageType: "energy" })).toBe(false);
    expect([0, 3, 5].map(cogitorRestore)).toEqual([1, 2, 3]);
  });
  it("Стадия 3: переброс W раз в Раунд; Logic вместо Charm", () => {
    expect(cogitorPactRules(cog(3), { kind: "skill", char: "wp" })[0].effects[0].limit).toMatch(/^once:round:/);
    expect(cogitorPactRules(cog(2), { kind: "skill", char: "wp" })).toEqual([]);
    const r = cogitorPactRules(cog(3, { logic: { total: 60 }, charm: { total: 30 } }), { kind: "skill", char: "fel", skill: "charm" });
    expect(r[0].effects[0]).toMatchObject({ target: "skill:charm", value: 30 });
  });
  it("Стадия 5: полудействие → Реакция; Вооружение ½I.b/½W.b на Стадии 4", () => {
    const flag = { combatId: "c", round: 2 };
    expect(cogitorTurnsHalfIntoReaction(cog(5), flag, { combatId: "c", round: 2, ap: 1 })).toBe(true);
    expect(cogitorTurnsHalfIntoReaction(cog(4), flag, { combatId: "c", round: 2, ap: 1 })).toBe(false);
    expect(daemonicArmamentRatings({ system: { rating: 3 }, actor: cog(4) })).toEqual({ x: 3, y: 2 });
  });
});

describe("Ревенант и Питати: снятие временного", () => {
  const base = [{ key: "primitive" }, { key: "balanced" }];
  const weapon = (flags, system) => ({ flags, system, updates: [], getFlag: (_s, k) => flags[k], unsetFlag: async (_s, k) => { delete flags[k]; },
    async update(u) { this.updates.push(u); } });
  it("свойства Духа — от данной базы", () => {
    expect(demonWeaponProps(base, [{ prop: { key: "felling", useWb: true } }], 3)).toEqual([{ key: "balanced" }, { key: "reinforced" }, { key: "felling", rating: 3 }]);
  });
  it("Дух поверх Наследия: конец боя оставляет Духа и чистит его снимок; урон не трогает", async () => {
    const w = weapon({},
      { legacy: { preProps: base, preDamage: "1d10" }, daemonWeapon: { demonWb: 3, properties: [] }, quality: "best" });
    const { SPIRIT_LEGACY_FLAG, SPIRIT_WEAPON_FLAG } = await import("../../module/rules/revenant.mjs");
    w.getFlag = (_s, k) => ({ [SPIRIT_LEGACY_FLAG]: { pre: {}, overSpirit: false }, [SPIRIT_WEAPON_FLAG]: {} })[k];
    await endSpiritLegacy(w);
    expect(w.updates[0]["system.weaponProps"]).toEqual([{ key: "balanced" }, { key: "reinforced" }]);
    expect(w.updates[0]["system.daemonWeapon.preProps"]).toEqual(base);
    expect(w.updates[0]).not.toHaveProperty("system.damage");
  });
  it("вплетённая сила не держится дальше начала Хода", async () => {
    const p = { type: "psychicPower", name: "С", system: { isSustained: true }, updates: [], getFlag: (_s, k) => k === "runicWeaveSustain", unsetFlag: async () => {},
      async update(u) { this.updates.push(u); } };
    await dropWovenSustain({ items: [p] });
    expect(p.updates[0]["system.isSustained"]).toBe(false);
  });
});

describe("Пакты: остаток", () => {
  it("вампир: срок поддержания — Раунды боя или часы мира", () => {
    // Включена до боя или в бою — всё равно: Ход за Раунд, дальше часы мира с того же места.
    let m = vampireSustainMark(3, "rounds", { now: 100 });
    for (let i = 0; i < 2; i++) m = vampireSustainTick(m);
    expect([vampireSustainExpired(m, { now: 100 }), vampireSustainExpired(m, { now: 106 })]).toEqual([false, true]);
    expect(vampireSustainExpired(vampireSustainTick(m), { now: 100 })).toBe(true);
    const h = vampireSustainMark(3, "hours", { now: 100 });
    expect(vampireSustainExpired(h, { now: 100 + 3 * 3600 - 1 })).toBe(false);
    expect(vampireSustainExpired(h, { now: 100 + 3 * 3600 })).toBe(true);
  });
  it("Каменное Сердце: видно только разгадавшему; Выжигание — лишь попаданием в сердце", () => {
    const cog = { id: "k", items: [{ type: "trait", name: "Heart of Stone / Каменное Сердце" }] };
    expect(heartOfStoneKnown({ flags: {} }, cog)).toBe(false);
    expect(heartOfStoneKnown({ flags: { "warhammer-dbc": { heartOfStoneKnown: { k: true } } } }, cog)).toBe(true);
    expect(heartOfStoneGuards(cog)).toBe(true);
    expect(heartOfStoneGuards(cog, { heart: true })).toBe(false);
    expect(heartOfStoneGuards({ items: [] })).toBe(false);
  });
  it("Когитор: пламя из раны от R, I и X; свойство Вооружения — всем профилям", () => {
    const cog = { items: [{ type: "talent", name: "Cogitor Pact Stage 3 / Стадия Пакта 3 (Когитор)" }] };
    for (const t of ["rending", "impact", "blast"]) expect(cogitorFlameTriggers(cog, { netDamage: 1, damageType: t }), t).toBe(true);
    expect(cogitorFlameTriggers(cog, { netDamage: 1, damageType: "energy" })).toBe(false);
    const sys = addArmamentProp({ weaponProps: [], profiles: [{ weaponProps: [{ key: "force" }] }] }, { key: "force" });
    expect(sys.weaponProps).toEqual([{ key: "force" }]);
    expect(sys.profiles[0].weaponProps).toHaveLength(1);
  });
});
