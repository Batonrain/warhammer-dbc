// «Хвосты» психосил (core, раздел «Психосилы») — чистые правила.
import { describe, it, expect } from "vitest";
import { PSY_TAILS, psyTailOf, psyTailHit, psyTailEffectImmune, psyTailPhenomena, psyTailRawProps, psyTailShockingMod, withTestMod,
  psyTailEffectProps, lightningBoltHaywire, lifeLeechProfile, mindSliverSplit, impaleMod, ramStopsAt, psyTailTerrain, psyBlockedLeft } from "../../module/rules/psy-tails.mjs";
import { carapaceOf, carapaceChipped, carapaceNullifies } from "../../module/rules/glacial-carapace.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

const NS = "warhammer-dbc";
const actor = (over = {}) => ({ uuid: "Actor.t", type: "character", items: [], flags: {}, system: { corruption: { value: 0 }, conditions: {} }, ...over });
const cor = v => actor({ system: { corruption: { value: v }, corruptionBonus: Math.floor(v / 10), conditions: {} } });

describe("хвосты психосил", () => {
  it("каждая сила таблицы есть в паке ровно одна и узнаётся по имени", () => {
    const docs = packDocuments("psychic-powers", "psychicPower").map(d => d.doc);
    for (const [name, key] of Object.entries(PSY_TAILS)) {
      const hit = docs.filter(d => d.name.split(" / ")[0] === name);
      expect(hit, name).toHaveLength(1);
      expect(psyTailOf(hit[0])).toBe(key);
      expect(String(hit[0].system.notes)).not.toContain("Не смоделировано");
    }
    expect(psyTailOf({ type: "talent", name: "Smite / Сокрушение" })).toBe("");
  });
  it("Очищающее Пламя по Порче: 0–29 нет, 30–59 половина, 60+ полный", () => {
    expect(psyTailHit("cleansingFlame", cor(29), { rawDamage: 11 }).skip).toBeTruthy();
    expect(psyTailHit("cleansingFlame", cor(30), { rawDamage: 11 }).patch).toEqual({ rawDamage: 6 });
    expect(psyTailHit("cleansingFlame", cor(60), { rawDamage: 11 })).toEqual({});
    expect(psyTailEffectImmune("cleansingFlame", cor(59), "blinding")).toContain("автоматически");
    expect(psyTailEffectImmune("cleansingFlame", cor(60), "blinding")).toBe("");
  });
  it("Очищение Души: +3×Cor.b с Порчи 60", () => {
    expect(psyTailHit("purgeSoul", cor(59), { rawDamage: 5 })).toEqual({});
    expect(psyTailHit("purgeSoul", cor(64), { rawDamage: 5 }).patch).toEqual({ rawDamage: 23 });
  });
  it("глухой не слышит Вопля; псайкера не бьют свои взрывы и Корона", () => {
    expect(psyTailHit("hellshriek", actor({ system: { conditions: { deafened: true } } })).skip).toBeTruthy();
    expect(psyTailHit("hellshriek", actor())).toEqual({});
    for (const k of ["electrosurge", "primordialAnnihilation", "corona", "foulCage"]) {
      expect(psyTailHit(k, actor(), { attackerUuid: "Actor.t" }).skip, k).toBeTruthy();
      expect(psyTailHit(k, actor(), { attackerUuid: "Actor.x" }).skip, k).toBeFalsy();
    }
    expect(psyTailHit("corona", actor(), { attackerUuid: "Actor.x", psyImmune: ["Actor.t"] }).skip).toBeTruthy();
  });
  it("Внутренняя Тьма не замечает брони; технику — только укрытий", () => {
    expect(psyTailHit("darknessWithin", actor()).patch).toEqual({ ignoreArmour: true, ignoreCover: true });
    expect(psyTailHit("darknessWithin", actor({ type: "vehicle" })).patch).toEqual({ ignoreCover: true });
  });
  it("Феномен: Сокрушение в обычном режиме — 99, Уничтожение — два Прорыва", () => {
    expect(psyTailPhenomena("smite", "normal")).toBe("only99");
    expect(psyTailPhenomena("smite", "push")).toBe("");
    expect(psyTailPhenomena("primordialAnnihilation", "safe")).toBe("doublePeril");
  });
  it("Ветер Хаоса добавляет свойство Покровителя; без него — ничего", () => {
    expect(psyTailRawProps("windOfChaos", [], { patron: "nurgle" })).toEqual([{ key: "toxic", rating: 0 }]);
    expect(psyTailRawProps("windOfChaos", [], { patron: "khorne" })).toEqual([]);
  });
  it("Shocking воплей −5×PR — на копии, реестр цел", () => {
    const p = { key: "shocking", def: { key: "shocking", auto: { targetEffect: { testMod: 0 } } } };
    expect(withTestMod(p, psyTailShockingMod("bansheeHowl", 4)).def.auto.targetEffect.testMod).toBe(-20);
    expect(p.def.auto.targetEffect.testMod).toBe(0);
    expect(psyTailShockingMod("smite", 4)).toBe(0);
  });
  it("Громовержец: свой Shocking основной цели и Оглохнуть; Осколки Крови — после пробития", () => {
    const shock = { key: "shocking", def: { key: "shocking", label: "S", auto: { targetEffect: { testMod: 0 } } } };
    expect(psyTailEffectProps("thundergod", [shock], { pr: 3 })[0].def.auto.targetEffect.testMod).toBe(-15);
    expect(psyTailEffectProps("bloodShards", [])[0].def.auto.targetEffect).toMatchObject({ condition: "bleeding", testMod: 10, onBreach: true });
  });
  it("Молния: Haywire (3) с 4 Успехов, результат Успехи−2", () => {
    expect(lightningBoltHaywire(3)).toBe(null);
    expect(lightningBoltHaywire(5)).toEqual({ rating: 3, power: 3 });
  });
  it("Вытягивание Жизни — по ранению псайкера", () => {
    expect(lifeLeechProfile("healthy").heal).toBe("");
    expect(lifeLeechProfile("dying")).toMatchObject({ damage: "2d10+2*PR", heal: "2d5+1" });
  });
  it("числа: Осколок Разума, Пронзание, Таран, ландшафт, Бич", () => {
    expect(mindSliverSplit(7)).toEqual({ wp: 4, int: 3 });
    expect(impaleMod(4, 1)).toBe(-7);
    expect([ramStopsAt(2, 1499), ramStopsAt(2, 1500)]).toEqual([false, true]);
    expect([psyTailTerrain("stormOfChange"), psyTailTerrain("boreas"), psyTailTerrain("smite")]).toEqual([-20, -10, 0]);
    const locked = { flags: { [NS]: { psyBlockedUntil: 100 } } };
    expect([psyBlockedLeft(locked, 40), psyBlockedLeft(locked, 100)]).toEqual([60, 0]);
  });
});

describe("Ледниковый Панцирь", () => {
  const iced = f => actor({ flags: { [NS]: { glacialCarapace: { ap: 4, itemUuid: "I", ...f } } } });
  it("R/I/X с пробитием крошит, остальное — нет", () => {
    expect(carapaceChipped(iced(), { damageType: "rending", breached: true })).toBe(true);
    expect(carapaceChipped(iced(), { damageType: "energy", breached: true })).toBe(false);
    expect(carapaceChipped(iced(), { damageType: "impact", breached: false })).toBe(false);
    expect(carapaceOf(iced({ ap: 0 }))).toBe(null);
  });
  it("гасит четыре свойства; глыба Коцита своё не гасит", () => {
    expect(carapaceNullifies(iced(), "concussive")).toBe(true);
    expect(carapaceNullifies(iced(), "shocking")).toBe(false);
    expect(carapaceNullifies(iced({ cocytus: true }), "snare", "I")).toBe(false);
    expect(carapaceNullifies(iced({ cocytus: true }), "snare", "J")).toBe(true);
  });
});
