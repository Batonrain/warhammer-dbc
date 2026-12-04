// test/rules/shield-mods.test.mjs — моды щитов И-10 «AP щита» (core стр. 226): Складной, Взрывное
// Экранирование, Реактивная Пластина, Павеза.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  shieldModsOn, shieldApDelta, shieldFolded, paviseDeployed, shieldBlastMult, paviseCoverAp,
  reactivePlateTriggers, reactivePlateOn
} from "../../module/rules/shield-mods.mjs";
import { shieldCoverageByLocation, reactivePlateCovering } from "../../module/combat/hand-shield.mjs";
import { weaponHandsRequired } from "../../module/rules/hands.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const mod = (effects, { host = "s1", name = "Мод", ...sys } = {}) =>
  ({ id: name, type: "weaponMod", name, system: { installedOn: host, requiresWorn: [], effects, ...sys } });
// Щит в левой руке, прикрывает свою руку и торс (Р1+Т), AP 4.
const shield = (id = "s1", sys = {}) => ({ id, type: "weapon", name: "Щит", system: {
  weaponClass: "melee", equipped: true, shieldAP: 4, shieldZones: "Р1+Т", weaponProps: [], ...sys }, flags: {},
  getFlag(scope, key) { return this.flags?.[scope]?.[key]; } });
const actorWith = (...items) => {
  const a = { id: "a", items: Object.assign([...items], { filter: f => items.filter(f), get: id => items.find(i => i.id === id) }) };
  for (const i of items) i.parent = a;
  return a;
};

describe("Складной", () => {
  it("AP −1; сложен — только своя рука, руку не занимает", () => {
    const s = shield();
    const open = actorWith(s, mod({ shieldApMod: -1, shieldFoldable: true }, { activatable: true, active: false }));
    const cov = shieldCoverageByLocation(open);
    expect(cov.leftArm.ap).toBe(3);
    expect(cov.body.ap).toBe(3);
    expect(weaponHandsRequired(s, open)).toBe(1);
    const s2 = shield();
    const folded = actorWith(s2, mod({ shieldApMod: -1, shieldFoldable: true }, { activatable: true, active: true }));
    const cf = shieldCoverageByLocation(folded);
    expect(cf.leftArm.ap).toBe(3);
    expect(cf.body.ap).toBe(0);
    expect(weaponHandsRequired(s2, folded)).toBe(0);
  });
  it("правая рука — правая", () => {
    const s = shield(); s.flags = { "warhammer-dbc": { heldHand: "right" } };
    const a = actorWith(s, mod({ shieldFoldable: true }, { activatable: true, active: true }));
    const c = shieldCoverageByLocation(a);
    expect(c.rightArm.ap).toBe(4);
    expect(c.leftArm.ap).toBe(0);
  });
});

describe("Взрывное Экранирование", () => {
  it("blastAp прикрытых локаций — вдвое; без мода — как ap", () => {
    const c = shieldCoverageByLocation(actorWith(shield(), mod({ blastShielding: true })));
    expect(c.body).toMatchObject({ ap: 4, blastAp: 8 });
    expect(c.head.blastAp).toBe(0);
    expect(shieldCoverageByLocation(actorWith(shield())).body.blastAp).toBe(4);
    expect(shieldBlastMult([mod({ blastShielding: true })])).toBe(2);
    expect(shieldBlastMult([])).toBe(1);
  });
});

describe("Реактивная Пластина", () => {
  it("срабатывает на 10+ X в прикрытую часть, не на 9 и не на R", () => {
    const plate = { id: "p" };
    expect(reactivePlateTriggers({ damageType: "blast", netDamage: 10, covered: true, plate })).toBe(true);
    expect(reactivePlateTriggers({ damageType: "blast", netDamage: 9, covered: true, plate })).toBe(false);
    expect(reactivePlateTriggers({ damageType: "rending", netDamage: 15, covered: true, plate })).toBe(false);
    expect(reactivePlateTriggers({ damageType: "blast", netDamage: 15, covered: true, plate: null })).toBe(false);
  });
  it("пластина находится только на щите, прикрывающем локацию; израсходованная — нет", () => {
    const a = actorWith(shield(), mod({ reactivePlate: true }, { name: "Пластина" }));
    expect(reactivePlateCovering(a, "body")?.name).toBe("Пластина");
    expect(reactivePlateCovering(a, "head")).toBe(null);
    const spent = actorWith(shield(), mod({ reactivePlate: true }, { spent: true }));
    expect(reactivePlateCovering(spent, "body")).toBe(null);
    expect(reactivePlateOn(spent, "s1")).toBe(null);
    expect(shieldModsOn(spent, "s1")).toEqual([]);
  });
});

describe("Павеза", () => {
  it("установлена — укрытие с AP щита (с поправкой модов), в руке не прикрывает, руку не занимает", () => {
    const s = shield();
    const a = actorWith(s, mod({ pavise: true }, { activatable: true, active: true }), mod({ shieldApMod: -1 }, { name: "Минус" }));
    expect(paviseCoverAp(a)).toBe(3);
    expect(shieldCoverageByLocation(a).body.ap).toBe(0);
    expect(weaponHandsRequired(s, a)).toBe(0);
    expect(paviseDeployed(shieldModsOn(a, "s1"))).toBe(true);
  });
  it("не установлена — укрытия нет, щит в руке как обычно", () => {
    const a = actorWith(shield(), mod({ pavise: true }, { activatable: true, active: false }));
    expect(paviseCoverAp(a)).toBe(0);
    expect(shieldCoverageByLocation(a).body.ap).toBe(4);
  });
  it("служебные: дельта AP, сложен", () => {
    expect(shieldApDelta([mod({ shieldApMod: -1 }), mod({ shieldApMod: -1 })])).toBe(-2);
    expect(shieldFolded([mod({ shieldFoldable: true }, { active: false })])).toBe(false);
  });
});

describe("Пак: четыре мода И-10 размечены", () => {
  const docs = allPackDocuments("weapon-mods");
  const by = start => docs.find(d => d.doc.name?.startsWith(start))?.doc;
  it("поля механики и тумблеры", () => {
    expect(by("Explosive Shielding /").system.effects.blastShielding).toBe(true);
    expect(by("Folding / Складной").system).toMatchObject({ activatable: true, toggleApCost: 0, effects: { shieldApMod: -1, shieldFoldable: true } });
    expect(by("Reactive Plates /").system.effects.reactivePlate).toBe(true);
    expect(by("Pavise /").system).toMatchObject({ activatable: true, toggleApCost: 1, effects: { pavise: true } });
    // Складное рукопашное оружие (другой мод с похожим именем) не тронуто.
    expect(by("Folding / Складное").system.effects.shieldFoldable).toBeUndefined();
  });
});

describe("Павеза: щит не надет — укрытия нет (ревью 01.12)", () => {
  it("включённая Павеза на снятом щите не прикрывает", () => {
    const s = shield("s1", { equipped: false });
    expect(paviseCoverAp(actorWith(s, mod({ pavise: true }, { activatable: true, active: true })))).toBe(0);
  });
});
