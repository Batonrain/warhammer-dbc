// test/data/player-labels-cover-packs.test.mjs
//
// У каждого ключа, который лист персонажа печатает словом, есть русская подпись.
//
// «Социум» писал homeworld и eliteArchetype, «Снаряжение» — bolt, lowtech и
// grenade: подпись берётся из словаря, а при промахе печатается сам ключ, и
// промах никто не замечал. Поэтому сверка идёт не со списком в тесте, а с тем,
// что реально лежит в компендиумах, — новый тип оружия без подписи её уронит.

import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sheetOf } from "../support/foundry-stub.mjs";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { WarhammerCharacterSheet } from "../../module/sheets/actor-sheet.mjs";
import { buildGetData } from "../../module/sheets/sheet-helpers.mjs";
import { ITEM_TYPES, WEAPON_TYPES, weaponTypeLabel } from "../../module/constants/items.mjs";
import { chooseReliableTypes } from "../../module/apps/reliable-soldier.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const readJson = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));

/** Предметы компендиумов нужных типов — свои и вложенные в акторов бестиария. */
function packItems(types) {
  const out = [];
  for (const file of allPacksFiles()) {
    if (path.relative(PACKS_SRC, file).startsWith("books")) continue;
    const doc = JSON.parse(packFileText(file));
    for (const item of [doc, ...(doc.items ?? [])]) if (types.includes(item.type)) out.push(item);
  }
  return out;
}

/** Контекст листа персонажа, у которого есть все эти предметы. */
function sheetContext(docs) {
  const items = docs.map((doc, i) => ({
    id: `i${i}`, name: doc.name, type: doc.type, flags: {}, effects: [],
    system: { ...structuredClone(doc.system), equipped: true }, getFlag: () => undefined
  }));
  const sheet = sheetOf(WarhammerCharacterSheet, { items, characteristics: {}, skills: {}, groupSkills: {} });
  sheet.actor.items.contents = sheet.actor.items;
  return buildGetData(sheet.actor);
}

/** Кодовое слово среди подписей: латиница со строчной буквы (bolt, eliteArchetype). */
const rawKeys = values => [...new Set(values.flatMap(v => String(v ?? "").match(/(?<![\p{L}\d])[a-z][A-Za-z_-]{2,}/gu) ?? []))];

describe("ITEM_TYPES — тип предмета словом («Социум», сверка с компендиумом)", () => {
  const types = Object.keys(readJson("system.json").documentTypes.Item);

  it("подписан каждый тип из system.json, теми же словами, что в словаре Foundry", () => {
    const ru = readJson("lang/ru.json").TYPES.Item;
    expect(Object.fromEntries(types.map(t => [t, ITEM_TYPES[t]]))).toEqual(Object.fromEntries(types.map(t => [t, ru[t]])));
  });
});

describe("«Снаряжение» и «Тело»: в таблицах нет ключей", () => {
  let ctx, docs;
  beforeAll(() => {
    docs = packItems(["weapon", "ammo", "drug", "implant", "talent"]);
    ctx = sheetContext(docs);
  }, PACK_SCAN_TIMEOUT);

  it("оружие: класс, тип и тип урона", () => {
    expect(ctx.gearWeapons.length).toBeGreaterThan(1000);
    expect(rawKeys(ctx.gearWeapons.flatMap(w => [w.weaponClass, w.weaponTypeLabel, w.damageType]))).toEqual([]);
  });

  it("боеприпасы: к какому оружию подходят", () => {
    expect(ctx.gearAmmo.length).toBeGreaterThan(100);
    expect(rawKeys(ctx.gearAmmo.map(a => a.weaponTypes))).toEqual([]);
  });

  it("препараты: категория, способ приёма, какие Состояния снимают и накладывают", () => {
    expect(ctx.gearDrugs.length).toBeGreaterThan(50);
    expect(rawKeys(ctx.gearDrugs.flatMap(d => [d.categoryLabel, d.deliveryLabel, ...d.specialSummary]))).toEqual([]);
  });

  it("импланты и Таланты: раздел и Бог", () => {
    expect(rawKeys(ctx.gearImplants.map(i => i.category))).toEqual([]);
    expect(rawKeys(ctx.abilityTalents.map(t => t.god))).toEqual([]);
  });

  it("шаблон печатает подпись, а ключ оставляет себе (кнопка чеки у гранаты)", () => {
    const html = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-gear.hbs"), "utf8");
    expect(html).toContain("<td>{{w.weaponTypeLabel}}</td>");
    expect(html).not.toContain("{{w.weaponType}}");
  });

  // Своя атака демона из бестиария хранит в поле уже русское слово.
  it("словарь не держит лишнего: каждый ключ встречается в компендиуме", () => {
    const used = new Set(docs.filter(d => d.type === "weapon").map(d => d.system.weaponType));
    expect(Object.keys(WEAPON_TYPES).filter(k => !used.has(k))).toEqual([]);
    expect(weaponTypeLabel("Естественное")).toBe("Естественное");
  });
});

describe("Надёжный Вояка: окно выбора типов", () => {
  it("тип стрелкового показан словом, а сохраняется ключом", async () => {
    let content = "";
    const { DialogV2 } = foundry.applications.api;
    const real = DialogV2.prompt;
    DialogV2.prompt = async cfg => { content = cfg.content; return null; };
    try {
      await chooseReliableTypes({
        name: "Вояка",
        items: [
          { type: "trait", name: "Reliable Soldier / Надёжный Вояка", system: {}, effects: [],
            flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
              { id: "e", kind: "capability", capabilityKey: "weapon.reliableSoldier" }] }] } },
            getFlag(ns, key) { return this.flags[ns]?.[key]; } },
          { type: "weapon", system: { weaponClass: "basic", weaponType: "bolt" }, flags: {}, effects: [], getFlag: () => undefined }
        ],
        getFlag: () => undefined
      });
    } finally { DialogV2.prompt = real; }
    expect(content).toContain('<option value="bolt">Болтерное</option>');
  });
});
