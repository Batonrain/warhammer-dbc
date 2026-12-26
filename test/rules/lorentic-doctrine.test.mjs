// Доктрина Лорентика (core стр. 373), решение Сергея 25.12 (вариант А): +I.b×2 к WS, BS, S, A —
// бонус к Характеристикам, пока у персонажа есть бионическая конечность или металлическая броня;
// раз в Ход до 3 Энергии — Unnatural S/A (+2) за каждую до следующего Хода.
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { PREDICATES, hasBionicLimbOrMetalArmour } from "../../module/rules/predicates.mjs";
import { entryWhenOk } from "../../module/rules/mech-when.mjs";
import { lorenticBoostPlan, lorenticTraitData, LORENTIC_FLAG } from "../../module/combat/lorentic-doctrine.mjs";

const doc = packDocById("packs-src/tech-powers/ТЕХНОЧУДЕСА/МОТИВОТЕУРГИЯ/Феррик", "760xpQGCLRGm7UXB");
const entries = doc.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);
const actorWith = items => ({ items });
const armour = (armorType, equipped = true) => ({ type: "armor", system: { armorType, equipped } });
const implant = (category, flags = { installed: true }) => ({ type: "implant", system: { category }, flags: { "warhammer-dbc": flags } });

describe("Доктрина Лорентика: бонус к Характеристикам", () => {
  it("четыре записи «Характеристика» +I.b×2 с условием «бионика или металлическая броня»", () => {
    const stat = entries.filter(e => e.kind === "characteristic");
    expect(stat.map(e => [e.charKey, e.field, e.op, e.value, e.when?.predicates])).toEqual(
      ["ws", "bs", "s", "ag"].map(k => [k, "total", "add", "int*2", { bionicOrMetalArmour: true }]));
    expect(entries.some(e => e.kind === "testMod")).toBe(false);
  });

  it("металлическая броня — надетая Панцирная или Силовая; Флак, Сетчатая, снятая — нет", () => {
    expect(hasBionicLimbOrMetalArmour(actorWith([armour("carapace")]))).toBe(true);
    expect(hasBionicLimbOrMetalArmour(actorWith([armour("power")]))).toBe(true);
    expect(hasBionicLimbOrMetalArmour(actorWith([armour("flak")]))).toBe(false);
    expect(hasBionicLimbOrMetalArmour(actorWith([armour("mesh")]))).toBe(false);
    expect(hasBionicLimbOrMetalArmour(actorWith([armour("power", false)]))).toBe(false);
  });

  it("бионическая конечность — только установленная и исправная", () => {
    expect(hasBionicLimbOrMetalArmour(actorWith([implant("bionic-arm")]))).toBe(true);
    expect(hasBionicLimbOrMetalArmour(actorWith([implant("bionic-leg")]))).toBe(true);
    expect(hasBionicLimbOrMetalArmour(actorWith([implant("bionic-arm", {})]))).toBe(false);
    expect(hasBionicLimbOrMetalArmour(actorWith([implant("bionic-arm", { installed: true, disabled: true })]))).toBe(false);
    expect(hasBionicLimbOrMetalArmour(actorWith([implant("cybernetic")]))).toBe(false);
  });

  it("условие записи проходит через реестр PREDICATES", () => {
    const e = entries.find(x => x.charKey === "s" && x.kind === "characteristic");
    expect(entryWhenOk(actorWith([armour("power")]), e, doc)).toBe(true);
    expect(entryWhenOk(actorWith([armour("flak")]), e, doc)).toBe(false);
    expect(PREDICATES.bionicOrMetalArmour(actorWith([]), {}, false)).toBe(true);
  });
});

describe("Доктрина Лорентика: Энергия в Unnatural S/A", () => {
  it("кнопка — запись kind:script, зовёт useLorenticBoost", () => {
    const scr = entries.find(e => e.kind === "script");
    expect(scr.code).toContain("useLorenticBoost(item)");
  });

  it("не больше 3 Энергии, не больше запаса, раз в Ход", () => {
    expect(lorenticBoostPlan({ s: 2, ag: 1, energy: 5 })).toEqual({ ok: true, total: 3 });
    expect(lorenticBoostPlan({ s: 3, ag: 1, energy: 5 }).ok).toBe(false);
    expect(lorenticBoostPlan({ s: 2, energy: 1 }).ok).toBe(false);
    expect(lorenticBoostPlan({ energy: 3 }).ok).toBe(false);
    expect(lorenticBoostPlan({ s: 1, energy: 3, usedThisTurn: true }).ok).toBe(false);
  });

  it("Трейт на срок: рейтинг 2×Энергия в поле, эффекте и имени; до того же Хода следующего Раунда", () => {
    const src = { _id: "x", name: "Unnatural Strength / Сверхъестественная Сила (X)", type: "trait",
      system: { rating: 1, effects: { charBonusStat: "s", charBonusValue: 1 } },
      effects: [{ _id: "e", system: { changes: [{ key: "system.characteristics.s.bonusFx", value: 1 }] } }], flags: {} };
    const d = lorenticTraitData(src, "s", 2, { combat: { id: "c1", round: 3, turn: 1 } });
    expect(d._id).toBeUndefined();
    expect(d.system.rating).toBe(4);
    expect(d.system.effects.charBonusValue).toBe(4);
    expect(d.effects[0].system.changes[0].value).toBe(4);
    expect(d.flags["warhammer-dbc"][LORENTIC_FLAG]).toBe(true);
    expect(d.flags["warhammer-dbc"].tempGrant).toMatchObject({ unit: "round", combatId: "c1", expiresAtRound: 4, expiresAtTurn: 1 });
    expect(src.system.rating).toBe(1);
    expect(lorenticTraitData(src, "ag", 1, { worldTime: 100 }).flags["warhammer-dbc"].tempGrant)
      .toMatchObject({ unit: "worldTime", expiresAt: 101 });
  });
});
