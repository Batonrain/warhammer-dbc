// test/rules/panel-script-abilities.test.mjs
//
// Возврат QA (01.12.2026): кнопки Калькулюса Логи (3-cc96, 596-r10) и
// Катафатического Гимна (127-7-core) считали верно, но жили только на листе
// своего предмета — на панели «Возможности сейчас» их не было. Запись
// kind:"script" без цены и частоты попадает на панель только с отметкой
// scriptOnPanel (rules/item-rules.mjs) — сторож, что отметка в паке стоит.

import { describe, it, expect } from "vitest";
import { packDocuments } from "../support/pack-docs.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { isItemActive } from "../../module/apps/effects.mjs";

const panelAbilities = doc =>
  rulesFromItemMechanics([{ ...doc, id: doc._id }])
    .flatMap(r => r.effects.map(e => ({ ...e, label: r.label })))
    .filter(e => e.kind === "scriptAbility");

describe("скрипт-кнопки на панели «Возможности сейчас»", () => {
  it("Калькулюс Логи — кнопка подсчёта видимых", () => {
    const d = packDocuments("talents", "talent").map(x => x.doc).find(x => x.name.startsWith("Calculus Logi"));
    const [btn, ...rest] = panelAbilities(d);
    expect(rest).toEqual([]);
    expect(btn.label).toMatch(/Калькулюс Логи/);
    expect(btn.itemId).toBe(d._id);
  });

  it("Катафатический Гимн — кнопка продления Императива", () => {
    const d = packDocuments("tech-powers", "techPower").map(x => x.doc).find(x => x.name.startsWith("Kataphatic Hymn"));
    const [btn, ...rest] = panelAbilities(d);
    expect(rest).toEqual([]);
    expect(btn.label).toMatch(/Катафатический Гимн/);
  });

  // Возврат QA 01.12 10:30: у нового жреца кнопки Гимна не было — Техночудо без
  // Процесса и без срока считается выключенным (isItemActive), и сбор правил
  // пропускал его целиком. Кнопка такого чуда и есть его применение — она
  // видна, пока чудо известно; прочие записи выключенного чуда не действуют.
  // Возврат QA 25.12 (пачка Г, 4): кнопка Доктрины Лорентика жила только в листе чуда.
  it("Доктрина Лорентика — кнопка «до 3 Энергии в Unnatural S/A»", () => {
    const d = packDocuments("tech-powers", "techPower").map(x => x.doc).find(x => x.name.startsWith("Doctrina Lorentica"));
    const [btn, ...rest] = panelAbilities(d);
    expect(rest).toEqual([]);
    expect(btn.label).toMatch(/Доктрина Лорентика/);
  });

  it("Гимн на панели и у выключенного чуда (настоящая проверка активности)", () => {
    const d = packDocuments("tech-powers", "techPower").map(x => x.doc).find(x => x.name.startsWith("Kataphatic Hymn"));
    const item = { ...d, id: d._id };
    expect(isItemActive(item)).toBe(false);
    const btns = rulesFromItemMechanics([item], isItemActive)
      .flatMap(r => r.effects).filter(e => e.kind === "scriptAbility");
    expect(btns).toHaveLength(1);
    expect(btns[0].itemId).toBe(d._id);
  });

  it("у выключенного чуда остальные записи не действуют", () => {
    const item = { id: "tp1", name: "Чудо", type: "techPower", system: { miracleType: "", sustained: false },
      flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
        { id: "e1", kind: "testMod", modScope: "all", modValue: 10 },
        { id: "e2", kind: "script", code: "1", scriptOnPanel: true }
      ] }] } } };
    const kinds = rulesFromItemMechanics([item], isItemActive).flatMap(r => r.effects.map(e => e.kind));
    expect(kinds).toEqual(["scriptAbility"]);
  });

  it("выключенное оружие кнопку на панель не даёт", () => {
    const item = { id: "w1", name: "Ствол", type: "weapon", system: { equipped: false },
      flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
        { id: "e2", kind: "script", code: "1", scriptOnPanel: true }
      ] }] } } };
    expect(rulesFromItemMechanics([item], isItemActive)).toEqual([]);
  });
});
