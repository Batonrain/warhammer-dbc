// test/rules/gear-c3b-auras.test.mjs — снаряжение С-3б (core стр. 243): Падший Штандарт, Жестокое Солнце, Сигнум.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fallenBannerTurnPlan } from "../../module/rules/fallen-banner.mjs";
import { entryQualityOk } from "../../module/rules/item-gates.mjs";
import { cruelSunOver, cruelSunMoraleRules, cruelSunActivationBlock, stripFaithProps, CRUEL_SUN_PENALTY } from "../../module/rules/cruel-sun.mjs";
import { signumBonusFor, signumRules, signumBonus, hasRetinalDisplay } from "../../module/rules/signum.mjs";
import { TURN_SCOPED_FLAGS } from "../../module/rules/turn-flags.mjs";

const NS = "warhammer-dbc";
const mark = q => ({ name: "Под Падшим Штандартом", flags: { [NS]: { fallenBannerMark: true, auraQuality: q } } });
const nurglite = (items, fatigue = 0) => ({ name: "Чумоносец", system: { alignment: "heretic", patronGod: "nurgle", fatigue: { value: fatigue } }, items });
const guard = (items = [], extra = {}) => ({ name: "Гвардеец", id: "g1", uuid: "Actor.g1", system: { alignment: "loyalist", fatigue: { value: 0 } }, items, ...extra });

describe("Падший Штандарт — тест Т в начале Хода", () => {
  it("нурглит с Усталостью бросает T+0, Good/Best — T+10", () => {
    expect(fallenBannerTurnPlan(nurglite([mark("common")], 2))).toEqual({ nurglite: true, mod: 0 });
    expect(fallenBannerTurnPlan(nurglite([mark("good")], 1))).toEqual({ nurglite: true, mod: 10 });
  });
  it("нурглит без Усталости не бросает", () => {
    expect(fallenBannerTurnPlan(nurglite([mark("best")], 0))).toBe(null);
  });
  it("прочие бросают всегда, Poor/Best — T−10; вне ауры — ничего", () => {
    expect(fallenBannerTurnPlan(guard([mark("common")]))).toEqual({ nurglite: false, mod: 0 });
    expect(fallenBannerTurnPlan(guard([mark("poor")]))).toEqual({ nurglite: false, mod: -10 });
    expect(fallenBannerTurnPlan(guard([]))).toBe(null);
  });
  it("метка ауры берёт Качество источника для гейта «Качество»", () => {
    const entry = { when: { quality: ["good", "best"] } };
    expect(entryQualityOk(entry, { system: {}, flags: { [NS]: { auraQuality: "good" } } })).toBe(true);
    expect(entryQualityOk(entry, { system: {}, flags: { [NS]: { auraQuality: "poor" } } })).toBe(false);
    expect(entryQualityOk(entry, { system: {}, flags: {} })).toBe(false);
  });
  it("данные: аура штандарта выдаёт метку, у метки четыре записи SPD по Покровителю и Качеству", () => {
    const find = (dir, re) => fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))).find(f => re.test(f));
    const banner = JSON.parse(fs.readFileSync(find("packs-src/gear", /Fallen_Banner.*\.json$/), "utf8"));
    const aura = banner.flags[NS].mechanics.flatMap(g => g.entries).find(e => e.kind === "aura");
    expect(aura).toMatchObject({ auraRadius: "wp", auraAffects: "all", auraIncludesSelf: true });
    expect(aura.when.patronGod).toEqual(["nurgle"]);
    const id = aura.sourceUuid.split(".").pop();
    const markDoc = JSON.parse(fs.readFileSync(find("packs-src/traits", new RegExp(`_${id}\\.json$`)), "utf8"));
    const spd = markDoc.flags[NS].mechanics[0].entries.map(e => [e.movementValue, e.when.negatePatronGod, e.when.quality.join("/")]);
    expect(spd).toEqual([["1", false, "poor/common"], ["2", false, "good/best"], ["-1", true, "common/good"], ["-2", true, "poor/best"]]);
  });
});

describe("Жестокое Солнце", () => {
  const sun = (activated = true) => ({ name: "Жестокое Солнце", flags: { [NS]: { cruelSun: true, ...(activated ? { activated: { combatId: "", at: 0 } } : {}) } } });
  const chaos = items => ({ name: "Тёмный Апостол", id: "c1", system: { alignment: "heretic" }, items });
  it("верящий (Лоялист) под горящим солнцем — −20 к Морали", () => {
    const holder = chaos([sun()]);
    const g = guard();
    expect(cruelSunOver(g, [holder, g])).toBe(holder);
    expect(cruelSunMoraleRules(holder)[0].effects[0]).toMatchObject({ target: "morale", value: CRUEL_SUN_PENALTY, auto: true });
  });
  it("не включено, не Лоялист или своё солнце — ничего", () => {
    expect(cruelSunOver(guard(), [chaos([sun(false)])])).toBe(null);
    expect(cruelSunOver(chaos([]), [chaos([sun()])])).toBe(null);
    const self = guard([sun()]);
    expect(cruelSunOver(self, [self])).toBe(null);
  });
  it("включение — только с Порчей 60+", () => {
    expect(cruelSunActivationBlock({ system: { corruption: { value: 59 } } })).toMatch(/60/);
    expect(cruelSunActivationBlock({ system: { corruption: { value: 60 } } })).toBe(null);
  });
  it("оружие теряет Sanctified", () => {
    expect(stripFaithProps([{ key: "sanctified" }, { key: "tearing" }])).toEqual([{ key: "tearing" }]);
  });
});

describe("Сигнум", () => {
  const target = { name: "Цель", id: "t1", uuid: "Actor.t1" };
  const holder = { name: "Наводчик" };
  const m = (bonus, ally = true, h = holder) => ({ holder: h, ally, mark: { actorUuid: "Actor.t1", bonus } });
  it("бонус по Качеству: +10, Good/Best +15", () => {
    expect(signumBonus({ system: { quality: "common" } })).toBe(10);
    expect(signumBonus({ system: { quality: "best" } })).toBe(15);
  });
  it("союзник с дисплеем получает больший бонус (не складывается)", () => {
    const best = signumBonusFor(guard(), target, [m(10), m(15, true, { name: "Второй" })], { hasDisplay: true });
    expect(best).toEqual({ value: 15, holder: "Второй" });
    expect(signumRules(best)[0].effects[0]).toMatchObject({ target: "attack", value: 15, auto: true });
  });
  it("без дисплея, не союзник, другая цель или сам носитель — ничего", () => {
    const a = guard();
    expect(signumBonusFor(a, target, [m(10)], { hasDisplay: false })).toBe(null);
    expect(signumBonusFor(a, target, [m(10, false)], { hasDisplay: true })).toBe(null);
    expect(signumBonusFor(a, { ...target, uuid: "Actor.x" }, [m(10)], { hasDisplay: true })).toBe(null);
    expect(signumBonusFor(holder, target, [m(10)], { hasDisplay: true })).toBe(null);
  });
  it("ретинальный дисплей — по имени предмета", () => {
    expect(hasRetinalDisplay({ items: [{ name: "Retinal Display / Ретинальный Дисплей", type: "gear", system: {} }] })).toBe(true);
    expect(hasRetinalDisplay({ items: [] })).toBe(false);
  });
  it("метка живёт до начала следующего Хода носителя", () => {
    expect(TURN_SCOPED_FLAGS).toHaveProperty("signumTarget");
  });
});
