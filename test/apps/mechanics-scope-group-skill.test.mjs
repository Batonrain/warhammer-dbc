// test/apps/mechanics-scope-group-skill.test.mjs
//
// Область «навык» у Модификатора теста / Переброса / Доп. Провалов / Скрипта
// по исходу: список обязан знать и групповые навыки (Знания, Языки, Ремесло…).
// Расчёт их понимает давно (resolve-test.mjs: skill:<группа> ловит ctx.group),
// а в дроплисте были только обычные — у Нечестивых Томов запись
// skillKey:"forbiddenLore" показывалась «— навык —», выбрать Знание было
// нельзя, а первый же клик затирал ключ (фидбек Сергея 01.01.2027).

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { buildMechanicsTabHtml, describeMechEntry, blankMechEntry } from "../../module/apps/mechanics.mjs";

const itemWith = (entry) => ({
  uuid: "Item.tome",
  getFlag: (_s, key) => key === "mechanics"
    ? [{ id: "g1", operator: "AND", entries: [{ id: "e1", ...entry }] }]
    : undefined
});

const skillSelect = (html) => html.match(/<select class="mech-reroll-skill"[\s\S]*?<\/select>/)?.[0] ?? "";

describe("Механика: групповой навык в области «навык»", () => {
  it("Модификатор теста — Запретные знания в списке и выбраны", () => {
    const sel = skillSelect(buildMechanicsTabHtml(itemWith({
      kind: "testMod", modScope: "skill", skillKey: "forbiddenLore", modValueMode: "flat", value: 20 }), true));
    expect(sel).toMatch(/<option value="forbiddenLore"\s+selected>/);
    expect(sel).toContain('value="athletics"');
  });

  it("Переброс — тот же список", () => {
    const sel = skillSelect(buildMechanicsTabHtml(itemWith({
      kind: "reroll", rerollScope: "skill", skillKey: "scholasticLore" }), true));
    expect(sel).toMatch(/<option value="scholasticLore"\s+selected>/);
  });

  it("подпись записи называет Знание по-русски, а не ключом", () => {
    const e = { ...blankMechEntry("reroll"), rerollScope: "skill", skillKey: "forbiddenLore" };
    expect(describeMechEntry(e)).toContain("Запретные знания");
    expect(describeMechEntry(e)).not.toContain("forbiddenLore");
  });
});
