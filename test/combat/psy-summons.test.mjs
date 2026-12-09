// Психосилы-призывы: Тёмный Призыв, Арсенал, Зов.
import "../support/foundry-stub.mjs";
import { afterEach, describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { PSY_SUMMONS, psySummonOf, LESSER_DAEMONS, SOUL_WEIGHTS, soulWeight, soulLoad, soulRoom, markLimit, markedItems, isMarkedBy, calledPatch, displacedArmour } from "../../module/rules/psy-summons.mjs";
import { psySummonOnSuccess, performArsenalPull } from "../../module/combat/psy-summons.mjs";
import { palmsFree } from "../../module/rules/hands.mjs";
const callHandBusy = actor => palmsFree(actor) < 1;
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";

const NS = "warhammer-dbc";
const docs = pack => allPackDocuments(pack).map(d => d.doc ?? d);
const before = { foundry: globalThis.foundry, game: globalThis.game };
afterEach(() => { Object.assign(globalThis, before); });

describe("таблицы", () => {
  it("каждая сила в паке одна, заметка честная", () => {
    const powers = docs("psychic-powers").filter(d => d.type === "psychicPower");
    for (const [name, key] of Object.entries(PSY_SUMMONS)) {
      const hits = powers.filter(p => psySummonOf(p) === key);
      expect(hits.map(p => p.name), name).toHaveLength(1);
      expect(hits[0].system.notes, name).not.toMatch(/Не смоделировано/);
    }
  });
  it("ранги демонов — как в Бестиарии", () => {
    const of = rank => docs("bestiary").filter(d => [].concat(rank).includes(d.system?.rank)).map(d => d.name.split(" / ").at(-1)).sort();
    expect([...LESSER_DAEMONS].sort()).toEqual(of(["lesser", "lesserNoPatron"]));
    expect([...SOUL_WEIGHTS[2]].sort()).toEqual(of("beast"));
    expect([...SOUL_WEIGHTS[3]].sort()).toEqual(of("greaterBeast"));
    expect([...SOUL_WEIGHTS[5]].sort()).toEqual(of("herald"));
  });
});

describe("Тёмный Призыв", () => {
  it("места в душе", () => {
    expect([soulWeight("Демонетка"), soulWeight("Juggernaut / Джаггернаут"), soulWeight("Герольд Кхорна")]).toEqual([1, 3, 5]);
    expect(soulLoad({ demonName: "Чумонос", budget: "vilest", successes: 4 })).toBe(4);
    expect(soulLoad({ demonName: "Джаггернаут", budget: "host", successes: 5 })).toBe(6);
    const a = { system: { characteristics: { wp: { bonus: 5 } }, corruptionBonus: 3 }, flags: { [NS]: { delayedSummons: [{ kind: "soul", demonName: "Герольд Кхорна" }, { kind: "ritual", demonName: "Чумонос" }] } } };
    expect(soulRoom(a)).toBe(3);
  });
  it("ритуал уходит в душу, сила на поддержании; тесно — не уходит", async () => {
    globalThis.foundry = { ...before.foundry, applications: { api: { DialogV2: { wait: async () => ({ store: "r1" }) } } } };
    globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
    const run = async wb => {
      const upd = [];
      const power = { id: "p", type: "psychicPower", name: "Dark Summoning / Тёмный Призыв", system: {}, update: async u => upd.push(u) };
      const a = { uuid: "Actor.a", name: "П", items: [power], system: { characteristics: { wp: { bonus: wb } }, corruptionBonus: 0 },
        flags: { [NS]: { delayedSummons: [{ id: "r1", kind: "ritual", demonName: "Герольд Кхорна", until: 50 }] } }, setFlag: async (_n, _k, v) => upd.push(v) };
      await psySummonOnSuccess(a, power, { deg: 1 });
      return upd;
    };
    expect(await run(5)).toEqual([[{ id: "r1", kind: "soul", demonName: "Герольд Кхорна", until: null }], { "system.isSustained": true }]);
    expect(await run(4)).toEqual([]);
  });
});

describe("Арсенал и Зов", () => {
  const mark = key => ({ [NS]: { psyMark: { caster: "Actor.a", power: key } } });
  const a = { uuid: "Actor.a", name: "П", system: { characteristics: { inf: { bonus: 3 } } }, items: [] };
  it("метки и пределы", () => {
    const b = { uuid: "Actor.b", items: [{ flags: mark("arsenal") }, { flags: {} }] };
    expect(markedItems(a, "arsenal", [a, b, b])).toHaveLength(1);
    expect(markedItems(a, "call", [a, b])).toHaveLength(0);
    expect([markLimit("arsenal", a), markLimit("call", a)]).toEqual([3, 1]);
    expect(isMarkedBy({ flags: mark("call") }, { uuid: "Actor.z" }, "call")).toBe(false);
    expect(calledPatch({ system: { equipped: false, stored: true } })).toEqual({ "system.equipped": true, "system.stored": false });
    const worn = { id: "w", type: "armor", system: { equipped: true } };
    expect(displacedArmour({ items: [worn] }, { id: "n", type: "armor" })).toEqual([worn]);
  });
  it("Зов призывает только в пустую руку (стр. 295)", () => {
    const blade = id => ({ id, type: "weapon", name: `Меч ${id}`, system: { weaponClass: "melee", grips: "1р", equipped: true } });
    const holder = items => ({ uuid: "Actor.h", system: {}, items });
    expect(callHandBusy(holder([]))).toBe(false);
    expect(callHandBusy(holder([blade("1")]))).toBe(false);
    expect(callHandBusy(holder([blade("1"), blade("2")]))).toBe(true);
  });
  it("Зов: встроенная атака и оружие-дендрит пустую ладонь не занимают (ревью 05.12)", () => {
    const blade = { id: "s", type: "weapon", name: "Меч", system: { weaponClass: "melee", grips: "1р", equipped: true } };
    const bite = { id: "b", type: "weapon", name: "Bite / Укус", system: { weaponClass: "melee", grips: "1р", equipped: true },
      flags: { [NS]: { integralAttack: true } }, getFlag: (s, k) => (s === NS && k === "integralAttack") };
    const dendrite = id => ({ id, type: "weapon", name: `Servo-Arm / Серво-Рука ${id}`, system: { weaponClass: "melee", grips: "1р", equipped: true, profileLabel: "Мехадендрит" } });
    const holder = items => ({ uuid: "Actor.h", system: {}, items });
    expect(callHandBusy(holder([bite, blade]))).toBe(false);
    expect(callHandBusy(holder([dendrite("1"), dendrite("2")]))).toBe(false);
    expect(callHandBusy(holder([bite, blade, { ...blade, id: "s2" }]))).toBe(true);
  });
  it("Зов: Железный Сад — два одноимённых дендрита (одна «рука») ладонь не занимают", () => {
    const blade = id => ({ id, type: "weapon", name: `Меч ${id}`, system: { weaponClass: "melee", grips: "1р", equipped: true } });
    const dendrite = id => ({ id, type: "weapon", name: "Servo-Arm / Серво-Рука", system: { weaponClass: "melee", grips: "1р", equipped: true, profileLabel: "Мехадендрит" } });
    const garden = { id: "ig", type: "talent", name: "Iron Garden / Железный Сад", system: {} };
    const holder = items => ({ uuid: "Actor.h", system: {}, items: [garden, ...items] });
    expect(palmsFree(holder([blade("1"), dendrite("d1"), dendrite("d2")]))).toBe(1);
    expect(palmsFree(holder([blade("1"), blade("2"), dendrite("d1"), dendrite("d2")]))).toBe(0);
  });
  it("с чужого листа — по метке, через ГМа", async () => {
    const item = { flags: mark("arsenal"), toObject: () => ({ _id: "x", name: "Меч", type: "weapon", system: { equipped: false, stored: true }, flags: mark("arsenal") }), delete: async () => { item.gone = true; } };
    const owner = { uuid: "Actor.b", items: { get: id => (id === "x" ? item : undefined) } };
    const made = [];
    const caster = { ...a, createEmbeddedDocuments: async (_t, d) => { made.push(...d); return d; } };
    const ok = op => checkTargetWrite(op, { initiatorOwned: true, initiator: caster, target: owner }).ok;
    expect([ok({ kind: "arsenalPull", itemId: "x" }), ok({ kind: "arsenalPull", itemId: "нет" }), ok({ kind: "arsenalPull", itemId: "x", z: 1 })]).toEqual([true, false, false]);
    await performArsenalPull(owner, { itemId: "x" }, caster);
    expect(made[0]).toMatchObject({ name: "Меч", system: { equipped: true, stored: false } });
    expect(item.gone).toBe(true);
    expect(await performArsenalPull(owner, { itemId: "x" }, { uuid: "Actor.z" })).toBe(null);
  });
});
