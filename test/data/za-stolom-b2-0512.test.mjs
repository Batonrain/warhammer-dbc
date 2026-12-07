// test/data/za-stolom-b2-0512.test.mjs
//
// Остаток «за столом», пачка Б2 (05.12.2026, разведка otvet-kod-zaglushki-0512.md):
// кнопки, которые подключены к готовым механизмам. Здесь — данные пака и
// разрешения кнопок; сами механизмы — в своих тестах.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { rubricRerollAllowed, RUBRIC_REROLL_FLAG } from "../../module/combat/rubric-reroll.mjs";
import { API as PSYKER_API } from "../../module/combat/elite-api/psykers.mjs";

const NS = "warhammer-dbc";
const scriptsOf = doc => (doc.flags?.[NS]?.mechanics ?? []).flatMap(g => g.entries).filter(e => e.kind === "script");

describe("Рубрика Аримана: переброс старых мутаций", () => {
  const doc = packDocById("packs-src/traits/Элитные_архетипы/Колдун_Рубрики", "9sJhwVzdna4nEq1K");
  it("кнопка Черты исполнима и зовёт rerollOldMutations из API скриптов", () => {
    const s = scriptsOf(doc).find(e => e.code.includes("rerollOldMutations(actor)"));
    expect(s).toBeTruthy();
    expect(() => new Function("rerollOldMutations", "actor", `return (async function(){${s.code}})`)).not.toThrow();
    expect(typeof PSYKER_API.rerollOldMutations).toBe("function");
  });
  it("разово: после переброса игроку — отказ, ГМу — можно; без Черты — нельзя", () => {
    const trait = { type: "trait", name: "Rubric of Ahriman / Рубрика Аримана", system: {} };
    const sorcerer = flags => ({ items: [trait], flags: { [NS]: flags } });
    expect(rubricRerollAllowed(sorcerer({})).ok).toBe(true);
    expect(rubricRerollAllowed(sorcerer({ [RUBRIC_REROLL_FLAG]: true })).ok).toBe(false);
    expect(rubricRerollAllowed(sorcerer({ [RUBRIC_REROLL_FLAG]: true }), true).ok).toBe(true);
    expect(rubricRerollAllowed({ items: [], flags: {} }).ok).toBe(false);
  });
});

import { collarQualityMod, collarHacker, collarBlastButton, COLLAR_METHODS } from "../../module/combat/slave-collar.mjs";
import { API as GEAR_API } from "../../module/combat/elite-api/gear.mjs";

describe("Рабский Ошейник: взлом (стр. 245)", () => {
  const doc = packDocById("packs-src/gear/Головное", "yAD75g7qsABInGp3");
  it("кнопка предмета исполнима и зовёт hackSlaveCollar из API скриптов", () => {
    const s = scriptsOf(doc).find(e => e.code.includes("hackSlaveCollar(item)"));
    expect(s).toBeTruthy();
    expect(() => new Function("hackSlaveCollar", "item", `return (async function(){${s.code}})`)).not.toThrow();
    expect(typeof GEAR_API.hackSlaveCollar).toBe("function");
  });
  it("Качество: Poor.Q +10, Common 0, Good.Q −10, Best.Q −20; Tech-Use −20, Security на I", () => {
    expect(["poor", "common", "good", "best"].map(q => collarQualityMod({ system: { quality: q } }))).toEqual([10, 0, -10, -20]);
    expect(COLLAR_METHODS.techUse.test).toEqual({ skill: "techUse", mod: -20 });
    expect(COLLAR_METHODS.security.test).toEqual({ skill: "security", charOverride: "int" });
  });
  it("взломщик — выбранный токен, если это не сам носитель", () => {
    const wearer = { uuid: "Actor.w" }, other = { uuid: "Actor.o" };
    expect(collarHacker(wearer, [{ actor: other }])).toBe(other);
    expect(collarHacker(wearer, [{ actor: wearer }])).toBe(wearer);
    expect(collarHacker(wearer, [])).toBe(wearer);
  });
  it("взрыв 2d10 X — кнопка урона типа «blast» по взломщику (ревью Б2)", () => {
    const btn = collarBlastButton(13, { name: "Ошейник" }, { uuid: "Actor.h", name: "Взломщик" });
    expect(btn).toContain(`data-damage-type="blast"`);
    expect(btn).toContain(`data-force-target="Actor.h"`);
    expect(btn).toContain(`data-damage="13"`);
  });
});

import { legacyWeaponsToCall, graspHandsShort } from "../../module/combat/endless-grasp.mjs";

describe("Бесконечная Хватка: Оружие Наследия в руку (стр. 252)", () => {
  const doc = packDocById("packs-src/gear/Мистическое", "cia9CsIofq2rIeWT");
  it("кнопка предмета исполнима и зовёт callLegacyWeapon из API скриптов", () => {
    const s = scriptsOf(doc).find(e => e.code.includes("callLegacyWeapon(item)"));
    expect(s).toBeTruthy();
    expect(() => new Function("callLegacyWeapon", "item", `return (async function(){${s.code}})`)).not.toThrow();
    expect(typeof GEAR_API.callLegacyWeapon).toBe("function");
  });
  it("призывается только Наследие и только не в руке", () => {
    const w = (id, legacy, equipped) => ({ id, type: "weapon", system: { legacy: { active: legacy }, equipped } });
    const a = { items: [w("a", true, false), w("b", true, true), w("c", false, false)] };
    expect(legacyWeaponsToCall(a).map(i => i.id)).toEqual(["a"]);
  });
  it("двуручное Оружие Наследия — нужны две свободные ладони", () => {
    const w = grips => ({ id: "w", type: "weapon", name: "Наследие", system: { weaponClass: "melee", grips, equipped: false } });
    const actor = { system: {}, items: [] };
    expect(graspHandsShort(w("2р"), actor, 1)).toBe(2);
    expect(graspHandsShort(w("2р"), actor, 2)).toBe(0);
    expect(graspHandsShort(w("1р"), actor, 1)).toBe(0);
  });
});

import fs from "node:fs";
import { riftSummons } from "../../module/rules/warp-talon-talents.mjs";
import { ruName } from "../../module/apps/demon-summon.mjs";

describe("Разлом: демоны на сцену из Бестиария", () => {
  it("у каждой группы призыва есть статблок Бестиария — тем же сравнением, что findBestiaryActor", () => {
    const names = new Set(fs.readdirSync("packs-src/bestiary", { recursive: true }).map(String)
      .filter(p => p.endsWith(".json") && !p.endsWith("_Folder.json"))
      .map(p => String(JSON.parse(fs.readFileSync(`packs-src/bestiary/${p}`, "utf8")).name ?? ""))
      .flatMap(n => [n, ruName(n)].map(s => s.toLowerCase())));
    const all = riftSummons([6, 6, 7, 7, 8, 8, 9, 9]);
    expect(all).toHaveLength(4);
    for (const s of all) expect(names.has(s.bestiary.toLowerCase()), s.bestiary).toBe(true);
  });
});

describe("Рюкзак Хирургеон (стр. 247): Нартеций и Пыточный Набор Best.Q", () => {
  it("две записи «Снаряжение» Best.Q указывают на настоящие предметы паков", () => {
    const doc = packDocById("packs-src/gear/Разное", "Ll96rDuhHk9wrapM");
    const eq = (doc.flags[NS].mechanics ?? []).flatMap(g => g.entries).filter(e => e.kind === "equipment");
    expect(eq.map(e => [e.equipQuality, e.equipMode])).toEqual([["best", "direct"], ["best", "direct"]]);
    const dirs = { gear: "packs-src/gear/Разное", tools: "packs-src/tools/Наборы_инструментов" };
    for (const e of eq) {
      const id = e.equipSourceUuid.split(".").pop();
      expect(e.equipSourceUuid).toBe(`Compendium.warhammer-dbc.${e.equipCategoryPack}.Item.${id}`);
      expect(packDocById(dirs[e.equipCategoryPack], id).name).toBe(e.equipSourceName);
    }
  });
});
