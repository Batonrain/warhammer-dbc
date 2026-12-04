// test/rules/trait-rating-rescale.test.mjs
//
// core-12 п.3 (находка QA 28.11.2026): смена рейтинга уже выданной Черты «(X)»
// двигает её эффекты. Данные — настоящие Черты пака: Страх (X) и Естественная
// Броня (X) с рейтингом 2.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { traitRescaleUpdates } from "../../module/rules/trait-rating-rescale.mjs";

const traits = () => packDocuments("traits", "trait").map(t => t.doc);
const byName = (list, re) => list.find(d => re.test(d.name));

describe("Черта (X): рейтинг 2 → 4", () => {
  it("Естественная Броня: все локации +4 вместо +2, armourAll 4", () => {
    const na = byName(traits(), /^Natural Armour .*\(X\)/);
    const upd = traitRescaleUpdates(na, 2, 4);
    expect(upd.effectUpdates).toHaveLength(1);
    const changes = upd.effectUpdates[0]["system.changes"];
    expect(changes.filter(c => c.key.startsWith("system.armorBonus.")).every(c => c.value === 4)).toBe(true);
    expect(upd.systemEffects.armourAll).toBe(4);
  }, PACK_SCAN_TIMEOUT);

  it("Страх: fearRating 4", () => {
    const fear = byName(traits(), /^Fear .*\(X\)/);
    const upd = traitRescaleUpdates(fear, 2, 4);
    expect(upd.effectUpdates[0]["system.changes"].find(c => c.key === "system.fearRating").value).toBe(4);
    expect(upd.systemEffects.fearRating).toBe(4);
  }, PACK_SCAN_TIMEOUT);

  it("тот же рейтинг или нулевой — без правок", () => {
    const fear = byName(traits(), /^Fear .*\(X\)/);
    expect(traitRescaleUpdates(fear, 2, 2)).toBeNull();
    expect(traitRescaleUpdates(fear, 0, 4)).toBeNull();
  }, PACK_SCAN_TIMEOUT);

  it("старый формат changes (без system) правится по своему пути", () => {
    const item = { system: { effects: null }, effects: [{ _id: "e1", changes: [{ key: "system.fearRating", value: "3" }] }] };
    expect(traitRescaleUpdates(item, 3, 5)).toEqual({ systemEffects: null, effectUpdates: [{ _id: "e1", changes: [{ key: "system.fearRating", value: 5 }] }] });
  });

  // Живая проверка QA 28.11: в Foundry v14 элемент system.changes несёт обратную
  // ссылку .effect на свой эффект — JSON.stringify падал на кольце, хук молчал.
  it("изменения с обратной ссылкой на эффект (как в живом v14) — без сбоя", () => {
    const eff = { id: "e1", system: { changes: [] } };
    const ch = { key: "system.fearRating", type: "override", value: "2" };
    Object.defineProperty(ch, "effect", { value: eff, enumerable: true });
    eff.system.changes.push(ch);
    const item = { system: { effects: { fearRating: 2 } }, effects: [eff] };
    const upd = traitRescaleUpdates(item, 2, 4);
    expect(upd.effectUpdates[0]["system.changes"][0]).toEqual({ key: "system.fearRating", type: "override", value: 4 });
    expect(upd.systemEffects.fearRating).toBe(4);
  });
});

// Замечание QA к 597-r5 (30.11): «рейтинг (X) у Unnatural не влияет на эффект
// (+1 при X=4)». Смена рейтинга на листе двигает и бонус Unnatural — замечание
// снято: Черту тогда создали через API сразу с рейтингом 4, мимо хука смены.
describe("Unnatural Strength (X): рейтинг 1 → 4", () => {
  it("бонус S.b +4, а не +1 шаблона", () => {
    const un = byName(traits(), /^Unnatural Strength /);
    expect(un.system.rating).toBe(1);
    const upd = traitRescaleUpdates(un, 1, 4);
    const ch = upd.effectUpdates[0]["system.changes"].find(c => /s\.bonusFx/.test(c.key));
    expect(ch.value).toBe(4);
    expect(upd.systemEffects.charBonusValue).toBe(4);
  }, PACK_SCAN_TIMEOUT);
});
