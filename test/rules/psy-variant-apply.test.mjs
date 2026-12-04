// test/rules/psy-variant-apply.test.mjs
//
// Окна выбора варианта психосил (6-core): что выбранное ложится на лист —
// Трейты компендиума, броня Живого Панциря, оружие Био-Пушки и когти Мантии,
// +20 Веретена Судьбы; снятие вместе с силой (книга core стр. 308, 332, 348).

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, vi } from "vitest";

const cardSpy = vi.fn(async () => {});
vi.mock("../../module/helpers/test-card.mjs", () => ({ postTestCard: (...a) => cardSpy(...a) }));
const windowSpy = vi.fn(async () => null);
vi.mock("../../module/apps/psy-variant-choice.mjs", () => ({ openPsyVariantSpec: (...a) => windowSpy(...a) }));
const infamy = { value: 1, max: 4 };
vi.mock("../../module/apps/infamy-points.mjs", () => ({
  actorInfamyValue: () => infamy.value, actorInfamyMax: () => infamy.max,
  changeActorInfamy: async (_a, d) => { infamy.value += d; } }));
vi.mock("../../module/apps/effects.mjs", () => ({ syncItemEffectsDisabled: async () => {} }));
import { packDocById } from "../support/pack-doc.mjs";
import {
  VARIANT_TRAITS, variantTraitPlan, variantTraitData, grantRating, ownTraitRating, bioCannonWeapon,
  carapaceArmour, fateLoomTrait, mantleClawsWeapon, variantDirectItems, psyVariantActive, PSY_VARIANT_SUMMON,
  fateLoomWoundsUp, fateLoomWoundsDown, fateLoomRounds, psyTimedRemoved
} from "../../module/rules/psy-variant-apply.mjs";
import { orphanedSummons, summonedBy } from "../../module/rules/summoned-weapon.mjs";
import { attackCharBest } from "../../module/rules/psy-arms.mjs";

const NS = "warhammer-dbc";
const power = (id = "pw1", extra = {}) => ({ id, type: "psychicPower", img: "", system: { isSustained: true }, flags: {}, ...extra });
const trait = (name, rating, flags = {}) => ({ id: name, type: "trait", name, system: { rating }, flags });
const pack = id => packDocById("packs-src/traits", id);

describe("Трейты варианта: компендиум и рейтинги", () => {
  it("все id Трейтов есть в паке и названы как в таблице", () => {
    for (const [key, def] of Object.entries(VARIANT_TRAITS)) {
      const doc = pack(def.id);
      expect(doc.name.toLowerCase(), key).toContain(def.name.toLowerCase());
    }
  });

  it("Лепка Плоти «(3/+2)»: нет Трейта — 3, есть Burrower (4) — итог 6", () => {
    expect(grantRating("burrower", [3, 2], null)).toBe(3);
    expect(grantRating("burrower", [3, 2], 4)).toBe(6);
    expect(grantRating("flyer", ["ab", 2], null, { ab: 4 })).toBe(4);
  });

  it("Natural Armour и Unnatural T — складываемый канал: при имеющемся копия несёт только прибавку", () => {
    expect(grantRating("naturalArmour", [2, 1], null)).toBe(2);
    expect(grantRating("naturalArmour", [2, 1], 3)).toBe(1);
    expect(grantRating("unnaturalT", [2, 2], 4)).toBe(2);
  });

  it("Multiple Arms (+2): рейтинг — полное число рук", () => {
    expect(grantRating("multipleArms", [null, 2], null)).toBe(4);
    expect(grantRating("multipleArms", [null, 2], 4)).toBe(6);
  });

  it("прежняя выдача этой же силы не считается «уже есть»", () => {
    const actor = { items: [trait("Natural Armour / Естественная Броня (X)", 2, { [NS]: { summonedBy: { sourceId: "pw1", kind: PSY_VARIANT_SUMMON } } }),
      trait("Flyer / Летун (X)", 6)] };
    expect(ownTraitRating(actor, "naturalArmour", "pw1")).toBeNull();
    expect(ownTraitRating(actor, "naturalArmour", "other")).toBe(2);
    expect(ownTraitRating(actor, "flyer", "pw1")).toBe(6);
  });

  it("Мантия: два набора — шесть Трейтов; Хищнические Дары — DNW без интегральной атаки, Unnatural S (3), Warp Weapon", () => {
    const plan = variantTraitPlan("daemonMantle", { sets: ["fortitude", "predator"], fortitude: ["naturalArmour", "regeneration", "unnaturalT"] });
    expect(plan.map(p => [p.key, p.rating])).toEqual([
      ["naturalArmour", 3], ["regeneration", 4], ["unnaturalT", 2], ["deadlyNaturalWeapons", 2], ["unnaturalS", 3], ["warpWeapon", null]]);
    expect(plan.find(p => p.key === "deadlyNaturalWeapons").noAttack).toBe(true);
    // Набор не выбран — его Трейты не выдаются, даже если остались в picks.
    expect(variantTraitPlan("daemonMantle", { sets: ["beast", "predator"], fortitude: ["sturdy"], beast: ["toxic"] }).map(p => p.key))
      .not.toContain("sturdy");
  });

  it("копия Natural Armour (3): AP-эффекты пересчитаны с 2 на 3, метка призыва силы", () => {
    const d = variantTraitData(pack(VARIANT_TRAITS.naturalArmour.id), { rating: 3, power: power() });
    expect(d.system.rating).toBe(3);
    const changes = d.effects.flatMap(e => e.system?.changes ?? e.changes ?? []);
    expect(changes.length).toBe(6);
    expect(changes.every(c => c.value === 3)).toBe(true);
    expect(summonedBy(d)).toMatchObject({ sourceId: "pw1", kind: PSY_VARIANT_SUMMON, psychic: true });
    expect(d._id).toBeUndefined();
  });

  it("DNW Мантии: интегральная атака снята (когти — своим оружием)", () => {
    const d = variantTraitData(pack(VARIANT_TRAITS.deadlyNaturalWeapons.id), { rating: 2, power: power(), noAttack: true });
    const kinds = (d.flags[NS].mechanics ?? []).flatMap(g => g.entries.map(e => e.kind));
    expect(kinds).not.toContain("integralAttack");
  });
});

describe("оружие, броня, +20", () => {
  it("Био-Пушка, Иглострел из руки при PR 7: 35 м, S/3/6, 1d10+7 R, Pen 7, ∞", () => {
    const w = bioCannonWeapon(power(), { profile: "needle", part: "arm" }, 7);
    expect(w.system).toMatchObject({ weaponClass: "pistol", grips: "1р", range: 35, rof_single: 1, rof_semi: 3, rof_full: 6,
      damage: "1d10+7", damageType: "rending", penetration: 7, magazineMax: 0 });
    expect(w.system.weaponProps.map(p => p.key)).toEqual(["crippling", "scatter"]);
    expect(w.system.special).toContain("∞");
  });

  it("Био-Пушка из торса: +1d10 Dmg, Independent и Recharge, без руки", () => {
    const w = bioCannonWeapon(power(), { profile: "acid", part: "torso" }, 8);
    expect(w.system.damage).toBe("2d10+16");
    expect(w.system.damageType).toBe("chemical");
    expect(w.system.grips).toBe("");
    expect(w.system.weaponProps.map(p => p.key)).toEqual(expect.arrayContaining(["independent", "recharge", "corrosive", "spray"]));
  });

  it("Хлыст: WS вместо BS по выбору — метка «больший»", () => {
    const w = bioCannonWeapon(power(), { profile: "whip", part: "arm" }, 7);
    expect(attackCharBest(w)).toBe(true);
    expect(attackCharBest(bioCannonWeapon(power(), { profile: "lance", part: "arm" }, 7))).toBe(false);
  });

  it("Живой Панцирь: 2 очка в торс и 1 в «+1» — торс 5 AP, остальное 0; Conductive", () => {
    const a = carapaceArmour(power(), { body: 2, plus: 1 });
    expect(a.type).toBe("armor");
    expect(a.system).toMatchObject({ body: 5, head: 0, leftArm: 0, equipped: true });
    expect(a.system.properties).toContain("conductive");
    expect(carapaceArmour(power(), { arms: 1 }).system).toMatchObject({ leftArm: 2, rightArm: 2 });
    expect(carapaceArmour(power(), {})).toBeNull();
  });

  it("Веретено Судьбы: +20 к W, T и выбранной (P → per) эффектом значения", () => {
    const [t] = variantDirectItems("fateLoom", power(), { char: "p" });
    const keys = t.effects[0].system.changes.map(c => c.key);
    expect(keys).toEqual(["system.characteristics.wp.totalFx", "system.characteristics.t.totalFx", "system.characteristics.per.totalFx"]);
    expect(t.effects[0].system.changes.every(c => c.value === 20)).toBe(true);
    expect(fateLoomTrait(power(), "t").effects[0].system.changes).toHaveLength(2);
  });

  it("Когти Мантии: Reinforced и выбранное свойство с рейтингом", () => {
    const w = mantleClawsWeapon(power(), "crippling");
    expect(w.system.weaponProps).toEqual([{ key: "reinforced" }, { key: "crippling", rating: 3 }]);
    expect(variantDirectItems("daemonMantle", power(), { sets: ["fortitude", "beast"] })).toEqual([]);
  });

  it("Веретено: Раны до 1d5, если ниже; в конце — до 0", () => {
    expect(fateLoomWoundsUp(1, 4)).toBe(4);
    expect(fateLoomWoundsUp(6, 4)).toBeNull();
    expect(fateLoomWoundsDown(7)).toBe(0);
    expect(fateLoomWoundsDown(-2)).toBeNull();
  });
});

describe("правки ревью окон вариантов", () => {
  it("Мантия «(X)» без плюса: с имеющимся — больший, не сумма; «(+X)» — прибавка", () => {
    const has = { toxic: 1, flyer: 6, naturalArmour: 2 };
    const plan = variantTraitPlan("daemonMantle", { sets: ["beast", "fortitude"], beast: ["toxic", "flyer", "darkSight"], fortitude: ["naturalArmour", "sturdy", "regeneration"] },
      { ab: 4, hasOf: k => has[k] ?? null });
    const r = Object.fromEntries(plan.map(p => [p.key, p.rating]));
    expect(r).toMatchObject({ toxic: 2, flyer: 6, naturalArmour: 3, regeneration: 4 });
    expect(variantTraitPlan("daemonMantle", { sets: ["beast"], beast: ["flyer"] }, { ab: 4 })[0].rating).toBe(4);
  });
  it("Веретено: срок 1d5+PR Раундов", () => {
    expect(fateLoomRounds(3, 6)).toBe(9);
    expect(fateLoomRounds(1, 0)).toBe(1);
  });
  it("снятие метки срока ловится и в v13 («-=psyTimed»), и в v14 (ключ с ForcedDeletion)", () => {
    const pw = { type: "psychicPower", flags: { [NS]: {} } };
    expect(psyTimedRemoved(pw, { flags: { [NS]: { "-=psyTimed": null } } })).toBe(true);
    expect(psyTimedRemoved(pw, { flags: { [NS]: { psyTimed: { _forced: "delete" } } } })).toBe(true);
    expect(psyTimedRemoved({ ...pw, flags: { [NS]: { psyTimed: { amount: 3 } } } }, { flags: { [NS]: { psyTimed: { amount: 3 } } } })).toBe(false);
    expect(psyTimedRemoved(pw, { system: { isSustained: false } })).toBe(false);
  });
  it("устаревшая метка срока при проверке с часами силу не держит", () => {
    const pw = power("m2", { system: { isSustained: false }, flags: { [NS]: { psyTimed: { unit: "worldTime", expiresAt: 100 } } } });
    expect(psyVariantActive(pw)).toBe(true);
    expect(psyVariantActive(pw, { worldTime: 50 })).toBe(true);
    expect(psyVariantActive(pw, { worldTime: 200 })).toBe(false);
  });
});

describe("снятие вместе с силой", () => {
  it("сила «Длительное» (метка срока) держит выданное; срок снят — выданное сирота", () => {
    const mantle = power("m1", { system: { isSustained: false }, flags: { [NS]: { psyTimed: { amount: 7 } } } });
    const claws = mantleClawsWeapon(mantle, "");
    const actor = { items: [mantle, { ...claws, id: "c1" }] };
    expect(psyVariantActive(mantle)).toBe(true);
    expect(orphanedSummons(actor)).toEqual([]);
    mantle.flags[NS] = {};
    expect(psyVariantActive(mantle)).toBe(false);
    expect(orphanedSummons(actor).map(i => i.id)).toEqual(["c1"]);
  });

  it("поддерживаемая сила: снято поддержание — выданное сирота", () => {
    const pw = power("b1");
    const actor = { items: [pw, { ...bioCannonWeapon(pw, { profile: "needle", part: "arm" }, 7), id: "w1" }] };
    expect(orphanedSummons(actor)).toEqual([]);
    pw.system.isSustained = false;
    expect(orphanedSummons(actor).map(i => i.id)).toEqual(["w1"]);
  });
});

describe("applyPsyVariant: выдача на актора", () => {
  let created, deleted;
  beforeEach(() => {
    created = []; deleted = []; cardSpy.mockClear();
    globalThis.fromUuid = async uuid => { const id = uuid.split(".").pop(); const d = pack(id); return { toObject: () => structuredClone(d) }; };
  });
  const makeActor = items => {
    const actor = { uuid: "Actor.a", name: "Псайкер", items: [...items], system: { characteristics: { ag: { bonus: 4 } } },
      createEmbeddedDocuments: async (_t, data) => { created.push(...data); data.forEach((d, i) => actor.items.push({ ...d, id: `n${created.length}-${i}` })); return data; },
      deleteEmbeddedDocuments: async (_t, ids) => { deleted.push(...ids); actor.items = actor.items.filter(i => !ids.includes(i.id)); } };
    return actor;
  };

  it("Лепка Плоти → Flyer (A.b); повторный выбор снимает прежний Трейт", async () => {
    const { applyPsyVariant } = await import("../../module/combat/psy-variant-apply.mjs");
    const pw = power("f1", { name: "Flesh Mould / Лепка Плоти" });
    const actor = makeActor([pw]);
    await applyPsyVariant({ actor, power: pw, kind: "fleshMould", picks: { mode: "trait", trait: "flyer" }, deg: 2, pr: 5 });
    expect(created.map(d => [d.name.split(" /")[0], d.system.rating])).toEqual([["Flyer", 4]]);
    expect(cardSpy).toHaveBeenCalledOnce();
    const firstId = actor.items.find(i => i.name.startsWith("Flyer")).id;
    await applyPsyVariant({ actor, power: pw, kind: "fleshMould", picks: { mode: "trait", trait: "naturalArmour" }, deg: 2, pr: 5 });
    expect(deleted).toContain(firstId);
    expect(actor.items.filter(i => i.type === "trait").map(i => i.name.split(" /")[0])).toEqual(["Natural Armour"]);
  });

  it("сила уже не действует — прежнее снято, нового нет", async () => {
    const { applyPsyVariant } = await import("../../module/combat/psy-variant-apply.mjs");
    const pw = power("c1", { system: { isSustained: false } });
    const actor = makeActor([pw, { ...carapaceArmour(pw, { body: 1 }), id: "old" }]);
    expect(await applyPsyVariant({ actor, power: pw, kind: "livingCarapace", picks: { points: { head: 1 } }, deg: 1 })).toEqual([]);
    expect(deleted).toEqual(["old"]);
    expect(created).toEqual([]);
  });
});

describe("Веретено Судьбы: каст", () => {
  beforeEach(() => {
    cardSpy.mockClear(); windowSpy.mockClear(); infamy.value = 1;
    globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = 3; return this; } };
    globalThis.game = { ...globalThis.game, combat: null, combats: [], time: { worldTime: 1000 } };
  });
  const loomActor = () => {
    const pw = { id: "fl", type: "psychicPower", name: "Fate Loom / Веретено Судьбы", system: { isSustained: false }, flags: { [NS]: {} },
      setFlag: async (_s, k, v) => { pw.flags[NS][k] = v; }, update: async () => {} };
    const actor = { name: "Колдун", system: { wounds: { value: 1 } }, items: [pw], update: async d => { actor.system.wounds.value = d["system.wounds.value"]; } };
    return { pw, actor };
  };
  it("успех: метка срока 1d5+PR, Раны до 1d5, Очки Бесчестия полные, окно открыто", async () => {
    const { psyVariantOnSuccess } = await import("../../module/combat/psy-variant-apply.mjs");
    const { pw, actor } = loomActor();
    await psyVariantOnSuccess(actor, pw, { deg: 2, epr: 6 });
    expect(pw.flags[NS].psyTimed).toBeTruthy();
    expect(psyVariantActive(pw)).toBe(true);
    expect(actor.system.wounds.value).toBe(3);
    expect(infamy.value).toBe(4);
    expect(windowSpy).toHaveBeenCalledOnce();
  });
  it("повтор, пока действует: ничего не восстанавливает, окна нет", async () => {
    const { psyVariantOnSuccess } = await import("../../module/combat/psy-variant-apply.mjs");
    const { pw, actor } = loomActor();
    await psyVariantOnSuccess(actor, pw, { deg: 2, epr: 6, wasActive: true });
    expect(pw.flags[NS].psyTimed).toBeUndefined();
    expect(infamy.value).toBe(1);
    expect(windowSpy).not.toHaveBeenCalled();
  });
});
