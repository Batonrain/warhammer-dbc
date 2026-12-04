// test/combat/psy-creatures.test.mjs — психосилы, призывающие существо (rules/psy-creatures.mjs).
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { PACK_SCAN_TIMEOUT, allPackDocuments } from "../support/pack-docs.mjs";
import { PSY_CREATURES, psyCreatureOf, CREATURE_BESTIARY, creatureLimit, creatureSustainExtra, applyAspect, formulaCreature, stagPicks, illusionMaxSize,
  tentacleCount, STAG_TRAITS, psyCreatureRules, heldRounds, holdDamage, willowBonus, nearestPrey } from "../../module/rules/psy-creatures.mjs";
import { superiorArmourAt } from "../../module/rules/superior-armour.mjs";
import { itemHasName } from "../../module/rules/predicates.mjs";

const NS = "warhammer-dbc";
const power = (name, extra = {}) => ({ id: "p1", uuid: "Actor.c.Item.p1", type: "psychicPower", name, system: { isSustained: true, sustainCost: 1, ...extra }, flags: {} });
const caster = { system: { psyker: { rating: 5 }, characteristics: { wp: { total: 55, bonus: 5 }, per: { total: 42, bonus: 4 } } }, items: [] };
const ch = v => ({ base: v, total: v, bonus: Math.floor(v / 10) });
const spirit = () => ({ system: { wounds: { max: 20, value: 20 }, characteristics: { bs: ch(30), ag: ch(45) } }, items: [
  { type: "weapon", name: "Fists / Кулаки", system: { range: 1, rangeMin: 0, weaponProps: [{ key: "crunch" }, { key: "imprecise" }] } },
  { type: "weapon", name: "Root Whip / Корневой Хлыст", system: { range: 7, rangeMin: 0, weaponProps: [] } },
  { type: "weapon", name: "Root Whip (Mighty) / Корневой Хлыст (Могучее)", system: { range: 3, rangeMin: 2, weaponProps: [] } }] });
const creature = (key, extra = {}, flags = {}) => ({ flags: { [NS]: { psyCreature: { key, pr: 6, basePr: 5, ...extra }, ...flags } }, items: [], system: {} });

describe("опознание и пределы", () => {
  it("все силы есть в паке, профили — в Бестиарии, Трейты оленя — в паке Черт", () => {
    const powers = allPackDocuments("psychic-powers").map(({ doc }) => doc);
    for (const name of Object.keys(PSY_CREATURES)) expect(powers.some(d => itemHasName(d, name)), name).toBe(true);
    const best = allPackDocuments("bestiary").map(({ doc }) => doc.name);
    for (const ru of Object.values(CREATURE_BESTIARY)) expect(best.some(x => x.endsWith(` / ${ru}`)), ru).toBe(true);
    const traits = allPackDocuments("traits").map(({ doc }) => doc);
    for (const [t] of [...STAG_TRAITS, ["Daemonic Armament"]]) expect(traits.some(d => itemHasName({ name: d.name }, t)), t).toBe(true);
    const talents = allPackDocuments("talents").map(({ doc }) => doc);
    for (const t of ["Lightning Attack", "Disarm", "Dexterous Fighter", "Eldanesh Technique"]) expect(talents.some(d => itemHasName({ name: d.name }, t)), t).toBe(true);
  }, PACK_SCAN_TIMEOUT);
  it("Лесных Духов до бPR, прочих по одному; духи сверх первого стоят поддержания", () => {
    expect(creatureLimit("forestSpirit", caster)).toBe(5);
    expect(creatureLimit("greatSpirit", caster)).toBe(1);
    const p = power("Forest Spirit / Лесной Дух");
    p.flags = { [NS]: { psyCreatures: ["a", "b", "c"] } };
    expect(creatureSustainExtra({ items: [p] })).toBe(2);
    expect(creatureSustainExtra({ items: [{ ...p, system: { ...p.system, isSustained: false } }] })).toBe(0);
    expect(psyCreatureOf({ ...p, type: "trait" })).toBe("");
  });
});

describe("аспекты", () => {
  it("Берёза: когти вместо кулаков и Lightning Attack", () => {
    const d = spirit();
    expect(applyAspect(d, "forestSpirit", "birch")).toEqual(["Lightning Attack"]);
    const w = d.items.find(i => i.name.startsWith("Claws"));
    expect([w.system.rangeMin, w.system.range]).toEqual([1, 3]);
    expect(w.system.weaponProps.map(p => p.key)).toEqual(["imprecise", "crippling", "tearing"]);
  });
  it("Дуб: Раны, BS и A, Сверхброня кроме сочленений", () => {
    const d = spirit();
    applyAspect(d, "greatSpirit", "oak");
    expect(d.system.wounds.max).toBe(100);
    expect([d.system.characteristics.bs.base, d.system.characteristics.ag.base]).toEqual([20, 35]);
    expect(superiorArmourAt(d, "body", "Торс").rating).toBe(3);
    expect(superiorArmourAt(d, "leftLeg", "Сочленение (Л. Нога)").rating).toBe(0);
  });
  it("Ива: без кулаков, хлыст 0–15, бонус Захвата", () => {
    const d = spirit();
    expect(applyAspect(d, "forestSpirit", "willow")).toContain("Disarm");
    expect(d.items.some(i => i.name.startsWith("Fists"))).toBe(false);
    expect(d.items.find(i => i.name.startsWith("Root Whip /")).system.range).toBe(15);
    expect(d.items.find(i => i.name.includes("(Mighty)")).system.range).toBe(3);
    expect(willowBonus(creature("forestSpirit", { aspect: "willow" }))).toBe(20);
    expect(willowBonus(creature("greatSpirit", { aspect: "willow" }))).toBe(30);
    expect(willowBonus(creature("greatSpirit", { aspect: "oak" }))).toBe(0);
  });
  it("без аспекта — без правок", () => { const d = spirit(); expect(applyAspect(d, "forestSpirit", "")).toEqual([]); expect(d).toEqual(spirit()); });
});

describe("профили по формуле", () => {
  it("Олень: Раны 10+2PR, урон 1d10+PR с учётом S.b, по Трейту за 3 Успеха", () => {
    const { data, pack } = formulaCreature("stag", caster, { pr: 6, picks: ["Flyer", "Burrower"] });
    expect(data.system.wounds.max).toBe(22);
    expect([data.system.characteristics.ws.base, data.system.characteristics.s.base, data.system.characteristics.int.base]).toEqual([55, 42, 10]);
    expect(data.items[0].system.damage).toBe("1d10+2"); // 6 − S.b 4
    expect(pack).toEqual([["Burrower", 6], ["Flyer", 12]]);
    expect([stagPicks(2), stagPicks(3), stagPicks(8)]).toEqual([0, 1, 2]);
  });
  it("Щупальца: Раны и поглощение PR, Unnatural S ½PR ▲", () => {
    const { data } = formulaCreature("tentacles", caster, { pr: 7 });
    expect(data.system.wounds.max).toBe(7);
    const changes = data.items.flatMap(i => i.effects ?? []).flatMap(e => e.system.changes);
    expect(changes.find(c => c.key.endsWith("s.bonusFx")).value).toBe(4);
    expect(changes.find(c => c.key.endsWith("t.bonusFx")).value + Math.floor(data.system.characteristics.t.base / 10)).toBe(7);
    expect(tentacleCount(7)).toBe(4);
  });
  it("Иллюзия: W во всём, AP = PR, оружие 0/½PR ▼", () => {
    const { data, pack } = formulaCreature("illusion", caster, { pr: 7, name: "Кхорнит", size: 2 });
    expect(data.name).toBe("Кхорнит");
    expect(new Set(Object.values(data.system.characteristics).map(c => c.base))).toEqual(new Set([55]));
    expect(data.system.skills.dodge.rank).toBe("knows");
    expect(pack).toEqual([["Daemonic Armament", 0, 3]]);
    expect(illusionMaxSize(8)).toBe(2);
  });
});

describe("правила и удержание", () => {
  it("+3×PR щупальцу; лес — галочки только у древесных духов", () => {
    expect(psyCreatureRules(creature("tentacles"))[0].effects[0]).toMatchObject({ value: 18, auto: true });
    const dryad = { items: [{ type: "trait", name: "Wood Spirit / Древесный Дух", system: {} }] };
    expect(psyCreatureRules(dryad)[0].effects.map(e => e.kind)).toEqual(["rollBonus", "rollMode"]);
    expect(psyCreatureRules({ items: [] })).toEqual([]);
  });
  it("Раунды удержания: урон +бPR за каждый, только у щупальца", () => {
    expect(holdDamage(creature("tentacles", {}, { psyHoldRounds: 2 }))).toBe(10);
    expect(heldRounds(creature("stag", {}, { psyHoldRounds: 2 }))).toBe(0);
  });
  it("хватает ближайшего свободного врага в 10 м", () => {
    const list = [{ actor: "a", distance: 12, enemy: true }, { actor: "b", distance: 3, enemy: true, held: true }, { actor: "c", distance: 5, enemy: true }, { actor: "d", distance: 1, enemy: false }];
    expect(nearestPrey(list).actor).toBe("c");
    expect(nearestPrey([list[0]])).toBe(null);
  });
});
