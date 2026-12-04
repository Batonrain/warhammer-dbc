// test/rules/flame-eater.test.mjs
//
// Странная Неуязвимость, субмутация 8 «Пожиратель Пламени» (core стр. 448): Реакцией втягивает стрелковые
// E-попадания до конца Раунда, копит самые мощные Dmg и Pen (по отдельности), со следующего Хода выпускает их
// атакой Rng 30, S, Spray; пока не выпустил — пожирать снова нельзя.

import "../support/foundry-stub.mjs";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import {
  formulaAverage, flameEaterHitEligible, flameEaterAbsorbing, flameEaterStartBlock, flameEaterStart,
  flameEaterAbsorb, flameEaterReady, flameEaterWeapon, FLAME_EATER_CAPABILITY, FLAME_EATER_FLAG
} from "../../module/rules/flame-eater.mjs";

vi.mock("../../module/helpers/test-card.mjs", () => ({ postTestCard: vi.fn(async () => null) }));

describe("Пожиратель Пламени: чистая часть", () => {
  it("среднее формулы урона", () => {
    expect(formulaAverage("2d10+4")).toBe(15);
    expect(formulaAverage("1d10")).toBe(5.5);
    expect(formulaAverage("1d5−1")).toBe(2);
    expect(formulaAverage("12")).toBe(12);
  });

  it("втягивает только стрелковые E-попадания", () => {
    const w = "Actor.a.Item.gun";
    expect(flameEaterHitEligible({ melee: false, damageType: "energy", weaponUuid: w })).toBe(true);
    expect(flameEaterHitEligible({ melee: true, damageType: "energy", weaponUuid: w })).toBe(false);
    expect(flameEaterHitEligible({ melee: false, damageType: "impact", weaponUuid: w })).toBe(false);
    // Не атака оружием: урон без оружия (зона, Феномен) и «хвост» психосилы.
    expect(flameEaterHitEligible({ melee: false, damageType: "energy" })).toBe(false);
    expect(flameEaterHitEligible({ melee: false, damageType: "energy", weaponUuid: w, psyTail: "burn" })).toBe(false);
  });

  it("Раунд пожирания: этот бой и этот Раунд", () => {
    const f = flameEaterStart({ combatId: "c1", round: 3 });
    expect(flameEaterAbsorbing(f, { combatId: "c1", round: 3 })).toBe(true);
    expect(flameEaterAbsorbing(f, { combatId: "c1", round: 4 })).toBe(false);
    expect(flameEaterAbsorbing(f, { combatId: "c2", round: 3 })).toBe(false);
  });

  it("копит самый мощный Dmg и самое большое Pen по отдельности", () => {
    let f = flameEaterStart({ combatId: "c1", round: 1 });
    f = flameEaterAbsorb(f, { formula: "1d10+4", subtype: "laser", pen: 7 });
    f = flameEaterAbsorb(f, { formula: "2d10+2", subtype: "flame", pen: 3 });
    f = flameEaterAbsorb(f, { formula: "1d10", subtype: "flame", pen: 1 });
    expect(f).toMatchObject({ dmg: "2d10+2", subtype: "flame", pen: 7, absorbed: 3 });
  });

  it("нельзя начать: вне боя, уже пожирает, не выпустил накопленное", () => {
    expect(flameEaterStartBlock(null, { combatId: "", round: 0 })).toMatch(/в бою/);
    const eating = flameEaterStart({ combatId: "c1", round: 2 });
    expect(flameEaterStartBlock(eating, { combatId: "c1", round: 2 })).toMatch(/Уже/);
    const charged = flameEaterAbsorb(eating, { formula: "1d10", pen: 1 });
    expect(flameEaterStartBlock(charged, { combatId: "c1", round: 3 })).toMatch(/выпустить/);
    // Ничего не втянул — в следующем Раунде можно снова.
    expect(flameEaterStartBlock(eating, { combatId: "c1", round: 3 })).toBe("");
  });

  it("выпустить можно только после Раунда пожирания и только накопленное", () => {
    const charged = flameEaterAbsorb(flameEaterStart({ combatId: "c1", round: 2 }), { formula: "2d10", pen: 4 });
    expect(flameEaterReady(charged, { combatId: "c1", round: 2 })).toBe(false);
    expect(flameEaterReady(charged, { combatId: "c1", round: 3 })).toBe(true);
    expect(flameEaterReady(flameEaterStart({ combatId: "c1", round: 2 }), { combatId: "c1", round: 3 })).toBe(false);
  });

  it("оружие «Выпущенное пламя»: Rng 30, S/–/–, Spray, E, накопленные Dmg и Pen, призвано мутацией", () => {
    const w = flameEaterWeapon({ dmg: "2d10+2", subtype: "flame", pen: 7 }, { id: "mut1" });
    expect(w.system).toMatchObject({ range: 30, rof_single: 1, rof_semi: 0, rof_full: 0, damage: "2d10+2",
      damageType: "energy", damageSubtype: "flame", penetration: 7 });
    expect(w.system.weaponProps.map(p => p.key)).toEqual(["spray"]);
    expect(w.flags["warhammer-dbc"].summonedBy).toMatchObject({ sourceId: "mut1", kind: "flameEater" });
  });

  it("запись пака: возможность только при строке 8", async () => {
    const { rulesFromItemMechanics } = await import("../../module/rules/item-rules.mjs");
    const doc = packDocById("packs-src/mutations/Общие_мутации", "LddtMZYmbMI2ZSa8");
    const item = label => ({ ...doc, id: "si", system: { ...doc.system, submutation: { label } },
      getFlag: (s, k) => doc.flags?.[s]?.[k] });
    const has = (label, key) => rulesFromItemMechanics([item(label)], () => true, { system: {}, items: [] })
      .some(r => (r.effects ?? []).some(e => e.kind === "grantFlag" && e.target === key));
    expect(has("8", FLAME_EATER_CAPABILITY)).toBe(true);
    expect(has("7", FLAME_EATER_CAPABILITY)).toBe(false);
    expect(has("1", "mutation.strangeInvulnerability.nakedShield")).toBe(true);
    expect(has("8", "mutation.strangeInvulnerability.nakedShield")).toBe(false);
  });
});

describe("Пожиратель Пламени: перехват попадания (без сцены — только сам Пожиратель)", () => {
  const eaterActor = flag => {
    const a = {
      id: "eater", uuid: "Actor.eater", name: "Пожиратель", type: "character", system: {},
      items: [{ id: "mut", type: "mutation", name: "Странная Неуязвимость", system: {},
        flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
          { id: "e", kind: "capability", capabilityKey: FLAME_EATER_CAPABILITY } ] }] } } }],
      flags: { "warhammer-dbc": { [FLAME_EATER_FLAG]: flag } },
      getFlag: (s, k) => a.flags[s]?.[k],
      setFlag: vi.fn(async (s, k, v) => { a.flags[s][k] = v; }),
      getActiveTokens: () => []
    };
    return a;
  };
  let saved;
  beforeEach(() => { saved = globalThis.game; });
  afterEach(() => { globalThis.game = saved; });
  const inCombat = (a, round) => {
    globalThis.game = { ...saved, combats: [{ id: "c1", started: true, round, combatants: [{ actor: a }] }] };
  };

  it("в Раунд пожирания стрелковое E-попадание втянуто, Dmg оружия и Pen копятся", async () => {
    const { flameEaterIntercept } = await import("../../module/combat/flame-eater.mjs");
    const a = eaterActor(flameEaterStart({ combatId: "c1", round: 2 }));
    inCombat(a, 2);
    const eaten = await flameEaterIntercept(a, { melee: false, damageType: "energy", rawDamage: 9, penetration: 2, weaponName: "Огнемёт", weaponUuid: "Actor.x.Item.flamer" });
    expect(eaten).toBe(true);
    expect(a.flags["warhammer-dbc"][FLAME_EATER_FLAG]).toMatchObject({ absorbed: 1, dmg: "9", pen: 2 });
  });

  it("рукопашное, не E, и уже следующий Раунд — урон как обычно", async () => {
    const { flameEaterIntercept } = await import("../../module/combat/flame-eater.mjs");
    const a = eaterActor(flameEaterStart({ combatId: "c1", round: 2 }));
    inCombat(a, 2);
    const weaponUuid = "Actor.x.Item.flamer";
    expect(await flameEaterIntercept(a, { melee: true, damageType: "energy", rawDamage: 9, weaponUuid })).toBe(false);
    expect(await flameEaterIntercept(a, { melee: false, damageType: "impact", rawDamage: 9, weaponUuid })).toBe(false);
    inCombat(a, 3);
    expect(await flameEaterIntercept(a, { melee: false, damageType: "energy", rawDamage: 9, weaponUuid })).toBe(false);
  });
});
