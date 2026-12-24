// test/sheets/roll-window-sources.test.mjs
// Пункты меню «Условие или поправка» окна проверки (sheets/roll-window/sources.mjs::ownMods):
// число живёт в своей колонке, имя короткое, ruleId доезжает до броска.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { ownMods } from "../../module/sheets/roll-window/sources.mjs";

const actor = (items = []) => ({ items, system: { paths: [] }, getFlag: () => undefined });
const rule = (label, value, more = {}) => ({ label, value, ruleId: `r.${label}`, ...more });
const names = mods => ownMods(actor(), { kind: "skill", skill: "tech", char: "int" }, { mods, autoMods: [] }).map(m => [m.label, m.note, m.value]);

describe("ownMods: имена пунктов", () => {
  it("число из имени уходит в свою колонку, пояснение в подпись", () => {
    expect(names([rule("Дока (+20)", 20), rule("Комби-Инструмент: +20 ремонт", 20), rule("Толстяк (−10)", -10)]))
      .toEqual([["Дока", "", 20], ["Комби-Инструмент", "ремонт", 20], ["Толстяк", "", -10]]);
  });

  it("у пункта без числа скобки с числом остаются: это его смысл", () => {
    expect(names([rule("Второй шанс (+2)", 0)])).toEqual([["Второй шанс", "+2", 0]]);
  });

  it("два пункта одного источника различимы и в чеке", () => {
    expect(names([rule("Дегустатор (нюх)", 10), rule("Дегустатор (вкус)", 10)]).map(n => n[0]))
      .toEqual(["Дегустатор (нюх)", "Дегустатор (вкус)"]);
  });

  it("ruleId, предвыбор и половина штрафа доезжают до броска", () => {
    const [m] = ownMods(actor(), { kind: "skill" }, { mods: [rule("Правило", 5, { preChecked: true, halvePenalty: true })], autoMods: [] });
    expect(m).toMatchObject({ ruleId: "r.Правило", checked: true, halve: true });
  });
});

describe("ownMods: предмет", () => {
  const ctx = { kind: "skill", skill: "tech" };
  const tool = { id: "t", name: "Tool/Инструмент", type: "gear", system: { quality: "good" },
    getFlag: (_, k) => (k === "rollMods" ? [{ label: "Ремонт", value: 10, when: { kind: "skill", skill: "tech" } }] : undefined) };

  it("в подписи назван сам предмет, чужой Навык пункт не показывает", () => {
    expect(ownMods(actor([tool]), ctx, { mods: [], autoMods: [] })[0]).toMatchObject({ label: "Ремонт", note: "Инструмент", value: 10 });
    expect(ownMods(actor([tool]), { kind: "skill", skill: "dodge" }, { mods: [], autoMods: [] })).toEqual([]);
  });

  it("Качество, которое уже дал реестр правил, второй раз не считается", () => {
    const count = resolved => ownMods(actor([tool]), ctx, resolved).length;
    const own = count({ mods: [], autoMods: [] });
    expect(own).toBe(2);
    expect(count({ mods: [], autoMods: [{ ruleId: "quality.t" }] })).toBe(own - 1);
  });
});
