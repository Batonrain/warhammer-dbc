// Психосилы-облики: оружие и щиты, правила Точности и Чутья, Рок/Экспертиза/Непобедимый.
import "../support/foundry-stub.mjs";
import { afterEach, describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { PSY_ARMS, psyArmOf, psyArmItems, psyArmsRules, fateOutcome, avoidFate, otherFate, sphereProps, powerArmouredLocations, umbralRating,
  bladesAttackedMods, bladesNotSpent, armRofMods, armNeverJams, arcShockingMod, arcHaywireMod, attackCharOf, unquenchable } from "../../module/rules/psy-arms.mjs";
import { psyArmOnSuccess, bladesChanged, armAttackBlocked } from "../../module/combat/psy-arms.mjs";
import { edgeHardArmourMod } from "../../module/rules/telekinetic-blades.mjs";
import { orphanedSummons } from "../../module/rules/summoned-weapon.mjs";

const NS = "warhammer-dbc";
const power = (name, sys = {}, over = {}) => ({ id: "pw", uuid: "Item.pw", type: "psychicPower", name, system: sys, flags: {}, ...over });
const actor = (items = [], over = {}) => ({ uuid: "Actor.a", name: "П", type: "character", items, flags: {}, system: { conditions: {}, characteristics: {} }, ...over });
const before = { game: globalThis.game };
afterEach(() => { globalThis.game = before.game; });

describe("таблица", () => {
  it("каждая сила есть в паке ровно одна, заметка честная", () => {
    const powers = allPackDocuments("psychic-powers").map(d => d.doc ?? d).filter(d => d.type === "psychicPower");
    for (const [name, key] of Object.entries(PSY_ARMS)) {
      const hits = powers.filter(p => psyArmOf(p) === key);
      expect(hits.map(p => p.name), name).toHaveLength(1);
      expect(hits[0].system.notes, name).not.toMatch(/Не смоделировано/);
    }
  });
});

describe("предметы силы", () => {
  const items = (key, o) => psyArmItems(key, power("x"), o);
  it("профили по книге", () => {
    expect(items("phantomFlame", { pr: 5 })[0].system).toMatchObject({ damage: "1d10+5", penetration: 5, damageSubtype: "flame", grips: "1р" });
    expect(items("whiteFlame", { pr: 5 })[0].system).toMatchObject({ damage: "1d10+10", penetration: 5 });
    const arc = items("electricArc", { pr: 7, tb: 4 })[0];
    expect(arc.system).toMatchObject({ damage: "2d10+8", penetration: 7, grips: "2р", damageSubtype: "electrical" });
    expect([arcShockingMod(arc), arcHaywireMod(arc)]).toEqual([-14, 2]);
    expect(items("tkHands", { pr: 3, wb: 4 })[0].system).toMatchObject({ damage: "1d5-3+4", range: 15 });
  });
  it("джеты и лезвия: W, без клина, очереди Вихря", () => {
    const jets = items("ridingFlame", { pr: 5 });
    expect(jets.map(i => i.type)).toEqual(["trait", "weapon", "weapon"]);
    expect(jets[0].system.rating).toBe(5);
    expect(jets[1].system).toMatchObject({ range: 25, rof_full: 4, magazineMax: 0, damage: "1d10+10" });
    expect(jets[1].system.special).toContain("∞");
    const [blades] = items("bladestorm", { pr: 6 });
    expect(blades.system).toMatchObject({ rof_full: 6, magazineMax: 6, magazineCur: 6, damage: "1d10+18", penetration: 6 });
    expect([attackCharOf(jets[1]), attackCharOf(blades), armNeverJams(jets[1]), armNeverJams(blades)]).toEqual(["wp", "wp", true, true]);
    expect(armRofMods(blades)).toEqual({ semi: 5, full: 10 });
    expect([bladesNotSpent(blades, "single", 1), bladesNotSpent(blades, "single", 0), bladesNotSpent(blades, "semi", 1)]).toEqual([true, false, false]);
    expect(bladesAttackedMods(4)).toMatchObject({ ranged: -8, melee: -8, calledDouble: false });
  });
  it("щит Мрачной Формы 20+5×PR до 80; всё растворяется без поддержания", () => {
    expect([umbralRating(4), umbralRating(20)]).toEqual([40, 80]);
    const item = { id: "s", ...items("umbralForm", { pr: 4 })[0] };
    const src = power("Umbral Form / Мрачная Форма", { isSustained: true });
    expect(orphanedSummons(actor([src, item]))).toEqual([]);
    src.system.isSustained = false;
    expect(orphanedSummons(actor([src, item]))).toEqual([item]);
  });
  it("манифестация кладёт предметы и зажигает наездника", async () => {
    const made = [], upd = [];
    const p = power("Riding Flame / Верхом на Пламени", { isSustained: false });
    p.update = async u => { upd.push(u); };
    const a = actor([p], { createEmbeddedDocuments: async (_t, d) => { made.push(...d); return d; }, update: async u => { upd.push(u); } });
    expect(await psyArmOnSuccess(a, p, { epr: 5 })).toBe(true);
    expect(made).toHaveLength(3);
    expect(upd[0]).toEqual({ "system.isSustained": true });
    expect(upd.some(u => u["system.conditions.burning"])).toBe(true);
    expect(await psyArmOnSuccess(a, power("Smite / Сокрушение"), { epr: 5 })).toBe(false);
  });
  it("лезвия тают: очередь «все», штраф, развеивание", async () => {
    const upd = [];
    const p = { ...power("Bladestorm / Вихрь Клинков", { isSustained: true }), update: async u => { upd.push(u); } };
    const [w] = psyArmItems("bladestorm", p, { pr: 5 });
    Object.assign(w, { actor: { items: { get: id => (id === "pw" ? p : null) } }, update: async u => { upd.push(u); } });
    w.system.magazineCur = 3;
    await bladesChanged(w, { system: { magazineCur: 3 } });
    expect(upd[0]).toEqual({ "system.rof_full": 3 });
    expect(upd[1][`flags.${NS}.attackedMods`].ranged).toBe(-6);
    w.system.magazineCur = 0;
    await bladesChanged(w, { system: { magazineCur: 0 } });
    expect(upd.at(-1)).toMatchObject({ "system.isSustained": false });
  });
  it("занятый джет и тень не стреляют; наездника не потушить", () => {
    const [, jet] = psyArmItems("ridingFlame", power("x"), { pr: 5 });
    expect(armAttackBlocked(actor(), jet)).toBe("");
    jet.flags[NS].psyJetsBusy = true;
    expect(armAttackBlocked(actor(), jet)).toContain("двигателями");
    expect(armAttackBlocked(actor([{ flags: { [NS]: { summonedBy: { kind: "umbralMerged" } } } }]), {})).toContain("тенью");
    expect(unquenchable(actor([power("Riding Flame / Верхом на Пламени", { isSustained: true })]))).toBe(true);
  });
});

describe("правила, пока поддерживается", () => {
  it("Точность: Размер до 5×PR, тонкая работа галочкой", () => {
    const r = psyArmsRules(actor([power("Precision / Точность", { isSustained: true, sustainedEpr: 3 })]));
    expect(r.filter(x => x.when.targetSizeMax).map(x => [x.when.targetSizeMax, x.effects[0].value])).toEqual([[-1, 10], [-2, 5]]);
    expect(r.filter(x => /^skill:/.test(x.effects[0].target)).every(x => x.effects[0].value === 15 && !x.effects[0].auto)).toBe(true);
    expect(psyArmsRules(actor([power("Precision / Точность", { isSustained: false, sustainedEpr: 3 })]))).toEqual([]);
  });
  it("Чутьё: Инициатива на Успехи", () => {
    expect(psyArmsRules(actor([power("Preternatural Awareness / Сверхъестественное Чутьё", { isSustained: true, sustainedDegree: 4 })]))[0].effects[0])
      .toMatchObject({ target: "initiative", value: 4, auto: true });
  });
  it("сферы: свойства сил Открытого Пламени пиромантии", () => {
    const bolt = power("Fire Bolt", { effect: "Атака · Открытое Пламя", discipline: "pyromancy" });
    const a = actor([power("White Flame / Белое Пламя", { isSustained: true }), power("Phantom Flame / Фантомное Пламя", { isSustained: true })]);
    expect(sphereProps(a, bolt, [{ key: "flame" }])).toEqual([{ key: "blinding", rating: 0 }, { key: "flame", rating: "2d10" }, { key: "unseen" }]);
    expect(sphereProps(a, power("Smite", { effect: "" }), [])).toEqual([]);
  });
  it("Телекинетическое Лезвие: I(Cr) +5", () => {
    const edge = power("Telekinetic Edge / Телекинетическое Лезвие", { isSustained: true, effects: { weaponBuff: { enabled: true, weaponId: "w" } } });
    const w = (t, s) => ({ id: "w", system: { damageType: t, damageSubtype: s } });
    expect(edgeHardArmourMod(actor([edge]), w("impact", "crushing"))).toBe(5);
    expect(edgeHardArmourMod(actor([edge]), w("rending", ""))).toBe(0);
  });
});

describe("судьба цели", () => {
  it("числа Рока и Экспертизы", () => {
    const doom = { pr: 4 }, expertise = { pr: 7 };
    expect(fateOutcome({ success: true, deg: 4 }, { doom })).toMatchObject({ success: false, deg: 1 });
    expect(fateOutcome({ success: true, deg: 5 }, { doom })).toMatchObject({ success: true, deg: 1 });
    expect(fateOutcome({ success: false, deg: 3 }, { doom })).toMatchObject({ success: false, deg: 3 });
    expect(fateOutcome({ success: false, deg: 3 }, { expertise })).toMatchObject({ success: true, deg: 1 });
    expect(fateOutcome({ success: true, deg: 2 }, { expertise })).toMatchObject({ success: true, deg: 7 });
    expect(fateOutcome({ success: true, deg: 9 }, { expertise })).toMatchObject({ success: true, deg: 9 });
  });
  it("действует на цель каста; Рок — только Избегание, Экспертиза — кроме него и Lore", () => {
    const flags = { [NS]: { psyTargets: ["Actor.a"] } };
    const doom = power("Doom / Рок", { discipline: "divination", isSustained: true, sustainedEpr: 3 }, { flags });
    const exp = power("Expertise / Экспертиза", { isSustained: true, sustainedEpr: 7 }, { flags });
    globalThis.game = { ...(before.game ?? {}), actors: [{ uuid: "Actor.p", items: [doom, exp] }], time: { worldTime: 0 } };
    const t = actor(), o = { success: true, deg: 2 };
    expect(avoidFate(t, o).success).toBe(false);
    expect(otherFate(t, o, { skill: "dodge" }).success).toBe(false);
    expect(otherFate(t, o, { skill: "awareness" }).deg).toBe(7);
    expect(otherFate(t, o, { group: "commonLore" }).deg).toBe(2);
    expect(avoidFate(actor([], { uuid: "Actor.other" }), o).success).toBe(true);
    expect(psyArmOf(power("Doom / Рок", { discipline: "farseer" }))).toBe("");
  });
  it("Непобедимый: только части в силовой броне", () => {
    const a = actor([{ type: "armor", system: { equipped: true, armorType: "power", body: 8, head: 0, leftArm: 8 } }]);
    expect(powerArmouredLocations(a, "Торс")).toEqual(["Л. Рука"]);
  });
});
