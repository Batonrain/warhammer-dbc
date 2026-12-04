// test/rules/weapon-mod-guard.test.mjs — моды оружия И-9 «Парирование и защита» (core стр. 226):
// Клинколомы, Фонарь, Безопасная Гарда, Зеркало, Якоря, Коготь Корвус.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  bladebreakersOffered, isDisarmableWeapon, hasDisarmTalent, offLanternOn, lanternOffered, safeguardApAt,
  hasRearMirror, mirrorBypass, deployedAnchors, corvusAllowsTechnique, corvusThrustMod, GUARD_SPEND_COST
} from "../../module/rules/weapon-mod-guard.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";
import { weaponProfiles, SAFEGUARD_GAUNTLET_LABEL } from "../../module/combat/weapon-profiles.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const mod = (effects, { host = "w1", name = "Мод", ...sys } = {}) =>
  ({ id: name, type: "weaponMod", name, system: { installedOn: host, requiresWorn: [], effects, ...sys } });
const weapon = (id, sys = {}, flags = {}) => ({ id, type: "weapon", name: id, system: { weaponClass: "melee", equipped: true, ...sys }, flags });
const actorWith = (...items) => {
  const a = { id: "a", items: Object.assign([...items], { filter: f => items.filter(f), get: id => items.find(i => i.id === id) }) };
  for (const i of items) i.parent = a;
  return a;
};

describe("Клинколомы", () => {
  const base = { parried: true, isMelee: true, leftover: 2, parryModFx: { bladebreakers: true }, attackerDisarmable: true, hasDisarm: true };
  it("кнопка — успешное Парирование оружия в руках, 2 Успеха в остатке и Талант Disarm", () => {
    expect(bladebreakersOffered(base)).toBe(true);
  });
  it("нет кнопки: 1 Успех, встроенное/естественное оружие, нет Таланта, нет мода, Парирование провалено", () => {
    expect(bladebreakersOffered({ ...base, leftover: GUARD_SPEND_COST - 1 })).toBe(false);
    expect(bladebreakersOffered({ ...base, attackerDisarmable: false })).toBe(false);
    expect(bladebreakersOffered({ ...base, hasDisarm: false })).toBe(false);
    expect(bladebreakersOffered({ ...base, parryModFx: {} })).toBe(false);
    expect(bladebreakersOffered({ ...base, parried: false })).toBe(false);
  });
  it("выбить можно булаву, меч, стартовое оружие Архетипа; нельзя — кулак/когти и оружие от Черты/импланта (решение Сергея К-В6)", () => {
    const mace = { type: "weapon", system: { meleeCategory: "Булава" }, flags: {} };
    const claws = { type: "weapon", system: {}, flags: { "warhammer-dbc": { integralAttack: true } } };
    const fromTrait = { type: "weapon", system: {}, flags: { "warhammer-dbc": { grantedByItem: "t1" } } };
    const fromImplant = { type: "weapon", system: {}, flags: { "warhammer-dbc": { grantedByItem: "i1" } } };
    const fromArchetype = { type: "weapon", system: {}, flags: { "warhammer-dbc": { grantedByItem: "ar1" } } };
    const owner = { items: [{ id: "t1", type: "trait" }, { id: "i1", type: "implant" }, { id: "ar1", type: "archetype" }] };
    expect(isDisarmableWeapon(owner, mace)).toBe(true);
    expect(isDisarmableWeapon(owner, fromArchetype)).toBe(true);
    expect(isDisarmableWeapon(owner, claws)).toBe(false);
    expect(isDisarmableWeapon(owner, fromTrait)).toBe(false);
    expect(isDisarmableWeapon(owner, fromImplant)).toBe(false);
    expect(isDisarmableWeapon(owner, null)).toBe(false);
    expect(hasDisarmTalent({ items: [{ type: "talent", name: "Disarm / Обезоружить" }] })).toBe(true);
    expect(hasDisarmTalent({ items: [{ type: "talent", name: "Disarming Strike / Что-то" }] })).toBe(false);
  });
  it("getModEffects несёт признак мода", () => {
    expect(getModEffects(actorWith(weapon("w1"), mod({ bladebreakers: true })), { id: "w1", system: {} }).bladebreakers).toBe(true);
  });
});

describe("Фонарь", () => {
  it("выключенный фонарь на этом щите — есть, включённый — нет, на другом щите — нет", () => {
    const shield = weapon("s1");
    const off = mod({ lanternBlinding: -2 }, { host: "s1", activatable: true, active: false });
    expect(offLanternOn(actorWith(shield, off), shield)?.id).toBe("Мод");
    const on = mod({ lanternBlinding: -2 }, { host: "s1", activatable: true, active: true });
    expect(offLanternOn(actorWith(shield, on), shield)).toBe(null);
    expect(offLanternOn(actorWith(shield, off), weapon("s2"))).toBe(null);
  });
  it("кнопка — только Парирование щитом рукопашной атаки с 2 Успехами", () => {
    const l = { id: "x" };
    expect(lanternOffered({ parried: true, isMelee: true, leftover: 2, parryIsShield: true, lantern: l })).toBe(true);
    expect(lanternOffered({ parried: true, isMelee: false, leftover: 2, parryIsShield: true, lantern: l })).toBe(false);
    expect(lanternOffered({ parried: true, isMelee: true, leftover: 2, parryIsShield: false, lantern: l })).toBe(false);
    expect(lanternOffered({ parried: true, isMelee: true, leftover: 1, parryIsShield: true, lantern: l })).toBe(false);
    expect(lanternOffered({ parried: true, isMelee: true, leftover: 3, parryIsShield: true, lantern: null })).toBe(false);
  });
});

describe("Безопасная Гарда", () => {
  it("+2 AP руке с оружием (по умолчанию правой), другой руке — 0", () => {
    const a = actorWith(weapon("w1"), mod({ safeguardAp: 2 }));
    expect(safeguardApAt(a, "rightArm")).toEqual({ ap: 2, primitive: 0 });
    expect(safeguardApAt(a, "leftArm")).toEqual({ ap: 0, primitive: 0 });
    expect(safeguardApAt(a, "body")).toEqual({ ap: 0, primitive: 0 });
  });
  it("оружие в левой руке — левая; примитивное оружие — примитивная броня; не надето — нет", () => {
    const left = actorWith(weapon("w1", {}, { "warhammer-dbc": { heldHand: "left" } }), mod({ safeguardAp: 2 }));
    expect(safeguardApAt(left, "leftArm").ap).toBe(2);
    const prim = actorWith(weapon("w1", { weaponProps: [{ key: "primitive" }] }), mod({ safeguardAp: 2 }));
    expect(safeguardApAt(prim, "rightArm")).toEqual({ ap: 0, primitive: 2 });
    const stowed = actorWith(weapon("w1", { equipped: false }), mod({ safeguardAp: 2 }));
    expect(safeguardApAt(stowed, "rightArm").ap).toBe(0);
  });
  it("профиль латной перчатки появляется у оружия с Гардой и только у него", () => {
    const w = weapon("w1", { profiles: [] });
    actorWith(w, mod({ gauntletProfile: true }));
    const p = weaponProfiles(w).find(x => x.label === SAFEGUARD_GAUNTLET_LABEL);
    expect(p).toMatchObject({ melee: true, generated: true, damage: "1d5+1", damageType: "impact", balance: -1 });
    const bare = weapon("w2", { profiles: [] });
    actorWith(bare, mod({ gauntletProfile: true }));
    expect(weaponProfiles(bare).some(x => x.label === SAFEGUARD_GAUNTLET_LABEL)).toBe(false);
  });
});

describe("Зеркало", () => {
  it("нужен надетый щит с зеркалом", () => {
    expect(hasRearMirror(actorWith(weapon("s1"), mod({ rearMirror: true }, { host: "s1" })))).toBe(true);
    expect(hasRearMirror(actorWith(weapon("s1", { equipped: false }), mod({ rearMirror: true }, { host: "s1" })))).toBe(false);
  });
  it("снимает только Незримость со спины, нужен Blind Fighting, уже засечённую не трогает", () => {
    const o = { rearOnlyUnseen: true, detected: false, blindFighting: true, mirror: true };
    expect(mirrorBypass(o)).toBe(true);
    expect(mirrorBypass({ ...o, rearOnlyUnseen: false })).toBe(false);
    expect(mirrorBypass({ ...o, blindFighting: false })).toBe(false);
    expect(mirrorBypass({ ...o, mirror: false })).toBe(false);
    expect(mirrorBypass({ ...o, detected: true })).toBe(false);
  });
});

describe("Якоря", () => {
  it("выпущенные — включённые моды-якоря; по щиту — только его", () => {
    const a = actorWith(weapon("s1"), mod({ anchors: true }, { host: "s1", name: "Якоря", activatable: true, active: true }),
      mod({ anchors: true }, { host: "s2", name: "Якоря2", activatable: true, active: false }));
    expect(deployedAnchors(a).map(m => m.name)).toEqual(["Якоря"]);
    expect(deployedAnchors(a, "s2")).toEqual([]);
  });
});

describe("Коготь Корвус", () => {
  const fx = { corvusTalon: true };
  const sword = { system: { meleeCategory: "Меч" } };
  it("меч/нож/глефа/копьё — Захват и Повалить; топор — нет; без мода — нет", () => {
    expect(corvusAllowsTechnique(fx, sword, null, "grapple")).toBe(true);
    expect(corvusAllowsTechnique(fx, sword, null, "knockdown")).toBe(true);
    expect(corvusAllowsTechnique(fx, sword, null, "stun")).toBe(false);
    expect(corvusAllowsTechnique(fx, { system: { meleeCategory: "Топор" } }, null, "grapple")).toBe(false);
    expect(corvusAllowsTechnique({}, sword, null, "grapple")).toBe(false);
  });
  it("Выпад −10 профилем копья у цепной глефы, прочие приёмы — 0", () => {
    const glaive = { system: { meleeCategory: "Глефа" } };
    expect(corvusThrustMod(fx, glaive, { label: "Копьё" }, "thrust")).toBe(-10);
    expect(corvusThrustMod(fx, glaive, null, "sweep")).toBe(0);
    expect(corvusThrustMod({}, glaive, null, "thrust")).toBe(0);
  });
});

describe("Пак: шесть модов И-9 размечены", () => {
  const docs = allPackDocuments("weapon-mods");
  const by = start => docs.find(d => d.doc.name?.startsWith(start))?.doc;
  it("поля механики и тумблеры", () => {
    expect(by("Blade Breaker /").system.effects.bladebreakers).toBe(true);
    expect(by("Lamp /").system).toMatchObject({ activatable: true, effects: { lanternBlinding: -2 } });
    expect(by("Safety Guard /").system.effects).toMatchObject({ safeguardAp: 2, gauntletProfile: true });
    expect(by("Mirror /").system.effects.rearMirror).toBe(true);
    const anchors = by("Anchors /");
    expect(anchors.system).toMatchObject({ activatable: true, toggleApCost: 1, effects: { anchors: true } });
    expect(anchors.flags["warhammer-dbc"].mechanics[0].entries[0].capabilityKey).toBe("resist.sturdy");
    expect(by("Corvus Claw /").system.effects.corvusTalon).toBe(true);
  });
});
