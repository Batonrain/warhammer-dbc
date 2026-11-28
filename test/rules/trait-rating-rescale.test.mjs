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
});
