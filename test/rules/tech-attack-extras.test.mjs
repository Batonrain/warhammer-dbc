// test/rules/tech-attack-extras.test.mjs — добавки атаки Люминен (пачка Ж, core стр. 388–389).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  techAttackSpec, evadeMinDegLine, techBoltCount, techDamageDeferred, coronaTargetMax, coronaAlive, coronaTriggers,
  maxDieOf, techRequiresBlock
} from "../../module/rules/tech-attack-extras.mjs";
import { coronaCovers, coronaAfterSpent } from "../../module/combat/electro-corona.mjs";
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";
import { techPackFlagPatch } from "../../module/migrations/tech-pack-flags.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { itemHasName } from "../../module/rules/predicates.mjs";
import { weaponPropsFromRules } from "../../module/rules/resolve-test.mjs";

const NS = "warhammer-dbc";
const packByEn = en => allPackDocuments("tech-powers").map(d => d.doc ?? d).find(d => String(d.name).startsWith(`${en} /`));

describe("данные пака: добавки атаки Люминен", () => {
  it("Всплеск, Сокрушение, Литания — Уклонение по Успехам; Сокрушение — ударная волна 3d10 X Blast ½I.b", () => {
    for (const en of ["Luminen Surge", "Luminen Smite", "Litany of the Electromancer"])
      expect(techAttackSpec(packByEn(en)).evadeMinDeg, en).toBe(true);
    const sec = techAttackSpec(packByEn("Luminen Smite")).secondary;
    expect(sec).toMatchObject({ damage: "3d10", damageType: "blast", penetration: 0 });
    expect(sec.weaponProps.map(p => p.key)).toEqual(["blast", "concussive"]);
  });
  it("Осквернение — молнии по нечётным Успехам, Мёртвая Зона 7 на 1d5−1; Литания — корона до I.b целей", () => {
    expect(techAttackSpec(packByEn("Luminen Desecration")).bolts).toMatchObject({ per: "oddDeg", haywirePower: 7, haywireRounds: "1d5-1", batteryDrain: true });
    expect(techAttackSpec(packByEn("Litany of the Electromancer")).corona).toEqual({ targets: "I.b" });
  });
});

describe("чистые правила", () => {
  it("строка Уклонения только при evadeMinDeg", () => {
    expect(evadeMinDegLine({ evadeMinDeg: true }, 3)).toMatch(/не меньше 3 Успехов/);
    expect(evadeMinDegLine({ evadeMinDeg: true }, 1)).toMatch(/не меньше 1 Успеха/);
    expect(evadeMinDegLine({}, 3)).toBe("");
  });
  it("молний — по нечётным Успехам: 1→1, 2→1, 3→2, 5→3", () => {
    const s = { bolts: { per: "oddDeg" } };
    expect([1, 2, 3, 4, 5].map(d => techBoltCount(s, d))).toEqual([1, 1, 2, 2, 3]);
    expect(techBoltCount({}, 5)).toBe(0);
  });
  it("корона: урон не бросается при активации, целей до I.b", () => {
    expect(techDamageDeferred({ corona: { targets: "I.b" } })).toBe(true);
    expect(techDamageDeferred({ evadeMinDeg: true })).toBe(false);
    expect(coronaTargetMax({ corona: { targets: "I.b" } }, 4)).toBe(4);
  });
  it("корона держится Успехи Раундов в своём бою; вне боя — без срока", () => {
    const e = { combatId: "c1", round: 2, rounds: 2 };
    expect(coronaAlive(e, { combatId: "c1", round: 3 })).toBe(true);
    expect(coronaAlive(e, { combatId: "c1", round: 4 })).toBe(false);
    expect(coronaAlive(e, { combatId: "c2", round: 2 })).toBe(false);
    expect(coronaAlive({ combatId: "" }, {})).toBe(true);
  });
  it("срабатывает от рукопашной и выстрела в упор, не от обычной стрельбы", () => {
    expect(coronaTriggers({ isMelee: true })).toBe(true);
    expect(coronaTriggers({ pointBlank: true })).toBe(true);
    expect(coronaTriggers({ meleeShot: true })).toBe(true);
    expect(coronaTriggers({})).toBe(false);
  });
});

describe("корона на жреце", () => {
  const litany = { id: "lit", system: { sustained: true } };
  const priest = (flag, item = litany) => ({ items: [item], flags: { [NS]: { electroCorona: flag } } });
  const ally = { uuid: "Actor.ally" };
  it("покрывает цель из списка, пока Литания в Процессах", () => {
    const flag = { itemId: "lit", targets: ["Actor.ally"], combatId: "", rounds: 1 };
    expect(coronaCovers(priest(flag), ally)).toBe(true);
    expect(coronaCovers(priest(flag), { uuid: "Actor.other" })).toBe(false);
    expect(coronaCovers(priest(flag, { id: "lit", system: { sustained: false } }), ally)).toBe(false);
  });
  it("разряд снимает одну цель; последней — флаг целиком", () => {
    const flag = { itemId: "lit", targets: ["A", "B"] };
    expect(coronaAfterSpent(flag, "A")).toEqual({ itemId: "lit", targets: ["B"] });
    expect(coronaAfterSpent({ itemId: "lit", targets: ["A"] }, "A")).toBeNull();
  });
  it("ГМ снимает корону по сокету только существующую и без лишних полей", () => {
    const target = priest({ itemId: "lit", targets: ["Actor.ally"] });
    const ctx = { initiatorOwned: true, initiator: {}, target };
    expect(checkTargetWrite({ kind: "electroCoronaSpent", defenderUuid: "Actor.ally" }, ctx)).toEqual({ ok: true });
    expect(checkTargetWrite({ kind: "electroCoronaSpent", defenderUuid: "Actor.x" }, ctx).ok).toBe(false);
    expect(checkTargetWrite({ kind: "electroCoronaSpent", defenderUuid: "Actor.ally", dmg: 9 }, ctx).ok).toBe(false);
  });
});

describe("миграция v3 доносит techAttack до выданных копий", () => {
  it("копия без флага получает его из пака", () => {
    const pack = { flags: { [NS]: { techAttack: { evadeMinDeg: true } } }, system: {} };
    const copy = { type: "techPower", system: { testSkill: "techUse", testMod: 0 }, flags: { [NS]: {} } };
    expect(techPackFlagPatch(copy, pack)).toEqual({ [`flags.${NS}.techAttack`]: { evadeMinDeg: true } });
  });
});

describe("Моравек, Руны, Инфрапеснь (пачка Ж)", () => {
  it("больший кубик урона — для телепорта Пасти", () => {
    expect(maxDieOf({ terms: [{ results: [{ result: 3, active: true }, { result: 8, active: true }] }, { number: 5 }] })).toBe(8);
    expect(maxDieOf({ terms: [{ number: 5 }] })).toBe(0);
    expect(techAttackSpec(packByEn("Moravec Maw")).teleportMaxDie).toBe(true);
  });
  it("Обряд Молчаливого Отречения — только при Обряде Ужаса в Процессах", () => {
    const silent = packByEn("Rite of Silent Renunciation");
    const dread = on => ({ type: "techPower", name: "Rite of Dread / Обряд Ужаса", system: { sustained: on } });
    expect(techRequiresBlock({ items: [dread(true)] }, silent, itemHasName)).toBe("");
    expect(techRequiresBlock({ items: [dread(false)] }, silent, itemHasName)).toMatch(/Обрядом Ужаса/);
    expect(techRequiresBlock({ items: [] }, packByEn("Luminen Surge"), itemHasName)).toBe("");
  });
  it("записи: Локус — Fear (1), Рунические Прерывание/Сканирование — Warp Sight, Светоч Загреуса — 4 свойства рукопашным", () => {
    const ent = en => packByEn(en).flags[NS].mechanics[0].entries;
    expect(ent("Moravec Locus")[0]).toMatchObject({ kind: "trait", rating: "1" });
    expect(ent("Moravec Locus")[0].sourceName).toMatch(/^Fear/);
    for (const en of ["Runic Interrupt", "Runic Scan"]) expect(ent(en)[0].sourceName).toMatch(/^Warp Sight/);
    expect(ent("Light of Elder Zagreus").map(e => [e.apScope, e.apKey])).toEqual([["highTechMelee", "extreme"], ["highTechMelee", "haywire"], ["highTechMelee", "reinforced"], ["highTechMelee", "sanctified"]]);
  });
});

describe("Маглев, Пастырь (пачка Ж)", () => {
  it("Маглев Колесница — только при Маглев Просветлении или Милости в Процессах", () => {
    const chariot = packByEn("Maglev Chariot");
    const tp = (name, on) => ({ type: "techPower", name, system: { sustained: on } });
    expect(techRequiresBlock({ items: [tp("Maglev Grace / Маглев Милость", true)] }, chariot, itemHasName)).toBe("");
    expect(techRequiresBlock({ items: [tp("Maglev Transcendence / Маглев Просветление", true)] }, chariot, itemHasName)).toBe("");
    expect(techRequiresBlock({ items: [tp("Maglev Ascension / Маглев Вознесение", true)] }, chariot, itemHasName)).toMatch(/Просветлением/);
  });
});

describe("область weapon:highTechMelee (Светоч Загреуса, ревью пачки Ж п.5)", () => {
  const rules = [{ id: "r", effects: [{ kind: "grantWeaponProp", target: "weapon:highTechMelee", propKey: "haywire" }] }];
  const blade = { system: { weaponProps: [] } };
  it("рукопашная оружием — да; безоружная, Primitive, стрельба — нет", () => {
    expect(weaponPropsFromRules(rules, { kind: "attack", isMelee: true, weapon: blade })).toHaveLength(1);
    expect(weaponPropsFromRules(rules, { kind: "attack", isMelee: true, unarmed: true, weapon: blade })).toEqual([]);
    expect(weaponPropsFromRules(rules, { kind: "attack", isMelee: true, weapon: { system: { weaponProps: [{ key: "primitive" }] } } })).toEqual([]);
    expect(weaponPropsFromRules(rules, { kind: "attack", isMelee: false, weapon: blade })).toEqual([]);
  });
});
