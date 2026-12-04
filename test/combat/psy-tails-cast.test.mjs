// «Хвосты» психосил, часть 2: гейты, попадания, выбор оружия Баллисты, проигранный тест.
import "../support/foundry-stub.mjs";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { psyTailGate, psyTailHit, deathgripBonus, choirTarget, oddSuccesses, combustionBlast, jumpMeters, fulminationSustain,
  isBioelectric, BANISHMENT_FLAG, FULMINATION_FREE_FLAG } from "../../module/rules/psy-tails.mjs";
import { manifestPrCeiling } from "../../module/rules/psyker-talents.mjs";
import { SKILL_RANKS } from "../../module/constants/characteristics.mjs";
import { ballistaProfiles, psyResistLost, insanityEnded } from "../../module/combat/psy-tails-cast.mjs";
import { psyTailCardHtml } from "../../module/combat/psy-tails.mjs";

const NS = "warhammer-dbc";
beforeEach(() => resetCaptured());
const actor = (over = {}) => ({ uuid: "Actor.t", name: "Ц", type: "character", items: [], flags: {}, system: { conditions: {}, characteristics: {}, corruption: { value: 0 } }, ...over });
const power = (name, sys = {}) => ({ type: "psychicPower", name, system: sys, flags: {} });

describe("гейты", () => {
  it("Бог Солнца — лишь с поддерживаемой Огненной Формой", () => {
    expect(psyTailGate("sunGod", actor(), null)).toContain("Огненную Форму");
    expect(psyTailGate("sunGod", actor({ items: [power("Fiery Form / Огненная Форма", { isSustained: false })] }), null)).toBeTruthy();
    expect(psyTailGate("sunGod", actor({ items: [power("Fiery Form / Огненная Форма", { isSustained: true })] }), null)).toBe("");
  });
  it("Изгнание — раз в Раунд", () => {
    const item = { flags: { [NS]: { [BANISHMENT_FLAG]: { combatId: "c", round: 2 } } } };
    expect(psyTailGate("banishment", actor(), item, { id: "c", round: 2, started: true })).toBeTruthy();
    expect(psyTailGate("banishment", actor(), item, { id: "c", round: 3, started: true })).toBe("");
  });
});

describe("попадание", () => {
  it("Гниль Нургла: герметичная броня спасает, прочая — нет", () => {
    const suit = props => actor({ items: [{ type: "armor", system: { equipped: true, properties: props } }] });
    expect(psyTailHit("nurglesRot", suit(["sealed"]))).toEqual({});
    expect(psyTailHit("nurglesRot", suit([])).patch).toEqual({ ignoreArmour: true });
  });
  it("Изгнание — демоны; Снос — объекты; Хватка — органика и половина при незнакомой физиологии", () => {
    expect(psyTailHit("banishment", actor()).skip).toBeTruthy();
    expect(psyTailHit("banishment", actor({ type: "daemon" }))).toEqual({});
    expect(psyTailHit("demolition", actor()).skip).toBeTruthy();
    expect(psyTailHit("deathgrip", actor({ type: "vehicle" })).skip).toBeTruthy();
    expect(psyTailHit("deathgrip", actor(), { rawDamage: 7, psyFormula: "half" }).patch).toEqual({ rawDamage: 4 });
    expect(psyTailHit("deathgrip", actor(), { rawDamage: 7, psyFormula: "plain" })).toEqual({});
  });
  it("свои взрывы не задевают", () => {
    for (const k of ["sunburst", "shockwave"]) expect(psyTailHit(k, actor(), { attackerUuid: "Actor.t" }).skip, k).toBeTruthy();
  });
});

describe("числа", () => {
  it("Хор: нурглит, глухой и мёртвый — мимо; чуткий слух −10", () => {
    expect(choirTarget(actor({ system: { conditions: { deafened: true } } }))).toBe(null);
    expect(choirTarget(actor())).toEqual({ mod: 0 });
    expect(choirTarget(actor({ items: [{ type: "talent", name: "Heightened Senses / Обострённые Чувства (Hearing)", system: {} }] }))).toEqual({ mod: -10 });
  });
  it("Medicae, нечётные Успехи, взрыв тела, прыжок", () => {
    expect(deathgripBonus(actor({ system: { skills: { medicae: { rank: "veteran" } } } }), SKILL_RANKS)).toBe(20);
    expect(deathgripBonus(actor({ system: { skills: { medicae: { rank: "untrained" } } } }), SKILL_RANKS)).toBe(0);
    expect([1, 2, 3, 4, 5].map(oddSuccesses)).toEqual([1, 1, 2, 2, 3]);
    const t = actor({ system: { characteristics: { wp: { bonus: 4 } }, psyker: { rating: 3 } } });
    expect(combustionBlast(t).size).toBe(4);
    expect(combustionBlast({ ...t, items: [power("Smite")] }).size).toBe(7);
    expect(jumpMeters(3)).toEqual({ length: 9, height: 4.5 });
  });
  it("Электропоглощение снимает с тPR лишь поддержание Фульминации", () => {
    const a = actor({ flags: { [NS]: { [FULMINATION_FREE_FLAG]: { untilTime: 100 } } }, system: { psyker: { rating: 6, currentRating: 3 } },
      items: [power("A", { isSustained: true, discipline: "fulmination", sustainCost: 2 }), power("B", { isSustained: true, discipline: "pyromancy" })] });
    expect(fulminationSustain(a)).toBe(2);
    expect(manifestPrCeiling(a, null, { worldTime: 50 })).toMatchObject({ max: 5, ignored: "electrodrain" });
    expect(manifestPrCeiling(a, null, { worldTime: 101 }).max).toBe(3);
    expect(isBioelectric(power("Neural Storm / Нейральный Шторм"))).toBe(true);
  });
});

describe("карточка и кнопки", () => {
  it("у сил волны есть кнопки", () => {
    const ctx = { actor: { uuid: "Actor.p", name: "П" }, item: { uuid: "Item.i", name: "С" }, pr: 4, deg: 2 };
    for (const [k, kind] of [["corpseBurst", "corpse"], ["jump", "jumpVault"], ["flameEater", "eatFlame"], ["electrodrain", "drain"]]) {
      expect(psyTailCardHtml(k, ctx), k).toContain(`data-kind="${kind}"`);
    }
  });
  it("Баллиста берёт одноручное рукопашное и его профили: +2×PR", () => {
    const w = (id, sys) => ({ id, type: "weapon", name: id, system: { weaponClass: "melee", grips: "1р", damage: "1d10+2", damageType: "rending", penetration: 3, weaponProps: [{ key: "tearing" }], profiles: [], ...sys } });
    const list = ballistaProfiles(actor({ items: [w("меч", { profiles: [{ label: "Плашмя", damage: "1d5" }] }), w("молот", { grips: "2р" }), w("ствол", { weaponClass: "pistol" })] }), 5);
    expect(list.map(x => x.value)).toEqual(["меч:0", "меч:1"]);
    expect(list[0].atk).toEqual({ damage: "1d10+2+10", damageType: "rending", damageSubtype: "", pen: 3, props: [{ key: "tearing" }] });
  });
});

describe("проигранный тест", () => {
  const before = { fromUuid: globalThis.fromUuid, Roll: globalThis.Roll };
  const run = async (name, target, total) => {
    const item = { ...power(name), uuid: "Item.x", actor: { uuid: "Actor.p", name: "П", items: [], system: { characteristics: {}, psyker: { rating: 4 } } } };
    globalThis.fromUuid = async () => item;
    globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = total; return this; } };
    try { return await psyResistLost(target, "Item.x", 3); } finally { globalThis.fromUuid = before.fromUuid; globalThis.Roll = before.Roll; }
  };
  it("посторонняя сила ничего не делает", async () => {
    expect(await run("Smite / Сокрушение", actor(), 1)).toBe("");
  });
  it("Безумие 1 — Ярость с Чертой на срок, снимается вместе с ней", async () => {
    const upd = [], made = [];
    const t = actor({ update: async u => { upd.push(u); }, createEmbeddedDocuments: async (_t, d) => { made.push(...d); return d; } });
    expect(await run("Insanity / Безумие", t, 1)).toContain("Ярость");
    expect(upd).toEqual([{ "system.inRage": true }]);
    expect(made[0].flags[NS]).toMatchObject({ psyInsanity: "rage", tempGrant: { unit: "worldTime" } });
    t.system.inRage = true;
    await insanityEnded({ parent: t, flags: made[0].flags });
    expect(upd[1]).toEqual({ "system.inRage": false });
  });
  it("Самовозгорание: бездушного не берёт", async () => {
    const t = actor({ items: [{ type: "trait", name: "Machine / Машина", system: {} }] });
    expect(await run("Spontaneous Combustion / Самовозгорание", t, 4)).toContain("нет души");
  });
});
