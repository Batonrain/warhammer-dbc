// Вливания в тело и доспех: Богорождённый, Мышечная Масса, Психосиловая Броня, Приготовленный Разум, Кровь Демонов.
import "../support/foundry-stub.mjs";
import { afterEach, describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { PSY_BODY, psyBodyOf, psyBodyItems, psyBodyRules, psyBodyGate, muscleNumbers, muscleHeadTb, daemonbloodTb, ablativeHeldBack,
  forceArmorAp, apBarred, DAY, BACKLASH_FLAG, GODKIN_AT_FLAG } from "../../module/rules/psy-body.mjs";
import { psyBodyOnSuccess } from "../../module/combat/psy-body.mjs";
import { applyWoundLoss } from "../../module/rules/wounds.mjs";

const NS = "warhammer-dbc";
const power = (name, sys = {}, flags = {}) => ({ id: "pw", uuid: "Item.pw", type: "psychicPower", name, system: sys, flags: { [NS]: flags } });
const actor = (items = [], system = {}, flags = {}) => ({ uuid: "Actor.a", name: "П", type: "character", items, flags: { [NS]: flags }, system: { wounds: {}, ...system } });
const armour = (sys = {}) => ({ type: "armor", name: "Латы", system: { equipped: true, body: 8, head: 0, ...sys } });
const before = { foundry: globalThis.foundry };
afterEach(() => { globalThis.foundry = before.foundry; });

describe("таблица", () => {
  it("каждая сила в паке одна, заметка честная", () => {
    const powers = allPackDocuments("psychic-powers").map(d => d.doc ?? d).filter(d => d.type === "psychicPower");
    for (const [name, key] of Object.entries(PSY_BODY)) {
      const hits = powers.filter(p => psyBodyOf(p) === key);
      expect(hits, name).toHaveLength(1);
      expect(hits[0].system.notes, name).not.toMatch(/Не смоделировано/);
    }
  });
});

describe("числа", () => {
  it("Мышечная Масса: полная и под броню", () => {
    expect(muscleNumbers(7, false)).toEqual({ s: 7, t: 4, ag: 4, ablative: 7 });
    expect(muscleNumbers(7, true)).toEqual({ s: 4, t: 4, ag: 2, ablative: 0 });
    expect(psyBodyItems("muscleMass", power("Muscle Mass"), { pr: 6 })).toHaveLength(4);
    expect(psyBodyItems("muscleMass", power("Muscle Mass"), { pr: 6, compact: true })).toHaveLength(3);
    expect(psyBodyItems("godkin", power("Godkin"), { pr: 7 }).map(i => i.system.rating)).toEqual([4, 4, 4, 10]);
  });
  it("правила, пока поддерживается, и откат", () => {
    const ids = a => psyBodyRules(a).map(r => r.id);
    expect(ids(actor([power("Godkin / Богорождённый", { isSustained: true })]))).toEqual(["psybody.godkin", "psybody.godkin.social"]);
    expect(ids(actor([power("Godkin / Богорождённый")]))).toEqual([]);
    expect(ids(actor([power("Force Armor / Психосиловая Броня", { isSustained: true })]))).toEqual(["psybody.forcearmor"]);
    expect(ids(actor([{ type: "trait", flags: { [NS]: { [BACKLASH_FLAG]: true } } }]))).toEqual(["psybody.backlash"]);
  });
  it("Богорождённый — попытка раз в сутки", () => {
    const p = power("Godkin / Богорождённый", {}, { [GODKIN_AT_FLAG]: 100 });
    expect(psyBodyGate(p, 100 + DAY - 1)).toContain("24 часа");
    expect(psyBodyGate(p, 100 + DAY)).toBe("");
    expect(psyBodyGate(power("Godkin"), 5)).toBe("");
  });
  it("ментальное ОД: физическое и атака его не тратят", () => {
    const a = actor([], { actionPoints: { value: 3 } }, { psyMentalAp: 1 });
    expect([apBarred(a, { physical: true }), apBarred(a, { attack: true }), apBarred(a, { physical: false }), apBarred(a)]).toEqual([1, 1, 0, 0]);
  });
});

describe("попадания", () => {
  it("Кровь Демонов: только под бронёй, не в глаз и не в сочленение", () => {
    const a = actor([power("Daemonblood / Кровь Демонов", { sustainedEpr: 5 }), armour()], { wounds: { ablative: 9 } }, { daemonbloodAblative: 6 });
    expect(daemonbloodTb(a, "body", "Торс")).toBe(3);
    expect(daemonbloodTb(a, "head", "Голова")).toBe(0);
    expect(daemonbloodTb(a, "body", "Сочленение / Шея")).toBe(0);
    expect([ablativeHeldBack(a, "body", "Торс"), ablativeHeldBack(a, "head", "Голова")]).toEqual([0, 6]);
  });
  it("Мышечная Масса не защищает голову", () => {
    const m = power("Muscle Mass / Мышечная Масса", { isSustained: true, sustainedEpr: 6 });
    const ut = { type: "trait", name: "Unnatural Toughness (X)", system: { rating: 3 }, flags: { [NS]: { summonedBy: { sourceId: "pw" } } } };
    const a = actor([m, ut], { wounds: { ablative: 4 } });
    expect([muscleHeadTb(a, "head"), muscleHeadTb(a, "body")]).toEqual([3, 0]);
    expect([ablativeHeldBack(a, "head", "Голова"), ablativeHeldBack(a, "body", "Торс")]).toEqual([4, 0]);
  });
  it("придержанный аблатив цел, урон идёт в Раны", async () => {
    let upd;
    const a = { system: { wounds: { value: 10, critical: 0, max: 10, ablative: 5, ablativeMax: 5 } }, update: async u => { upd = u; } };
    expect((await applyWoundLoss(a, 4, { ablativeHeld: 3 })).ablativeAbsorbed).toBe(2);
    expect([upd["system.wounds.ablative"], upd["system.wounds.value"]]).toEqual([3, 8]);
  });
  it("Психосиловая Броня: AP против Warp Weapon — эPR каста", () => {
    expect(forceArmorAp(actor([power("Force Armor", { isSustained: true, sustainedEpr: 5 })]))).toBe(5);
    expect(forceArmorAp(actor([power("Force Armor", { sustainedEpr: 5 })]))).toBe(0);
  });
});

describe("манифестация", () => {
  it("Богорождённый: Трейты, аблатив, предел Раундов", async () => {
    const made = [], upd = [];
    const p = power("Godkin / Богорождённый");
    p.update = async u => { upd.push(u); };
    const a = actor([p], { wounds: { ablative: 2 } });
    a.createEmbeddedDocuments = async (_t, d) => { made.push(...d); return d; };
    a.update = async u => { upd.push(u); };
    expect(await psyBodyOnSuccess(a, p, { epr: 7 })).toBe(true);
    expect(made).toHaveLength(4);
    expect(upd[0]["system.isSustained"]).toBe(true);
    expect(upd[0][`flags.${NS}.vampireSustain`].label).toContain("7 Раундов");
    expect(upd[1]).toEqual({ "system.wounds.ablative": 23 });
    expect(await psyBodyOnSuccess(a, power("Smite"), { epr: 7 })).toBe(false);
  });
});
