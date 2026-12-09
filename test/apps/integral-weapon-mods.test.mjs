// test/apps/integral-weapon-mods.test.mjs
//
// 595-r0 (возврат QA 01.12.2026): встроенные моды оружия (Оптический Прицел
// Игловинтовки и т.п.) — часть самого ствола, а не выдача «пока надето».
// Купленное/перенесённое/выданное в рюкзак оружие не надето, и раньше
// syncGrantedEquipment по isItemActive(оружие)=false тут же снимал только что
// выданный мод. Теперь встроенный мод живёт, пока оружие у актора, в любом
// состоянии; повторные прогоны и надевание его не задваивают.

import "../support/foundry-stub.mjs";
import { resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach } from "vitest";
import { applyItemMechanics, syncGrantedEquipment } from "../../module/apps/mechanics.mjs";

const FLAG = "warhammer-dbc";

const SOURCES = {
  "Compendium.m.scope": { name: "Оптический Прицел", type: "weaponMod", system: { weight: 0.5, installedOn: "" } },
  "Compendium.g.sling": { name: "Ремень", type: "gear", system: { weight: 0.2 } }
};

function makeDoc(data, id) {
  const doc = { id, ...structuredClone(data) };
  doc.getFlag = (_s, k) => doc.flags?.[FLAG]?.[k];
  return doc;
}

function weaponOnActor({ equipped = false, entries, applied } = {}) {
  const actor = new Actor();
  actor.system = {};
  const list = [];
  actor.items = list;
  list.get = id => list.find(i => i.id === id);
  let seq = 0;
  actor.createEmbeddedDocuments = async (_t, docs) => {
    const made = docs.map(d => makeDoc(d, `m-${seq++}`));
    list.push(...made);
    return made;
  };
  actor.deleteEmbeddedDocuments = async (_t, ids) => {
    for (const id of ids) list.splice(list.findIndex(i => i.id === id), 1);
    return ids;
  };
  const own = {
    mechanics: [{ id: "g1", operator: "AND", entries: entries ?? [
      { id: "e-scope", kind: "equipment", equipSourceUuid: "Compendium.m.scope", equipSourceName: "Оптический Прицел", equipInstall: true, equipQty: 1 }
    ] }],
    ...(applied ? { mechanicsApplied: applied } : {})
  };
  const item = {
    id: "w-needle", uuid: "Actor.a.Item.w-needle", type: "weapon", name: "Игловинтовка",
    system: { equipped }, parent: actor, effects: [],
    getFlag: (_s, k) => own[k],
    setFlag: async (_s, k, v) => { own[k] = v; return v; },
    unsetFlag: async (_s, k) => { delete own[k]; },
    update: async () => item,
    createEmbeddedDocuments: async () => [],
    deleteEmbeddedDocuments: async () => []
  };
  list.push(item);
  return { actor, item, list };
}

const mods = list => list.filter(i => i.type === "weaponMod");

beforeEach(() => {
  resetCaptured();
  globalThis.game.user = { isGM: true };
  globalThis.fromUuid = async uuid => {
    const d = SOURCES[uuid];
    return d ? { ...d, toObject: () => structuredClone(d) } : null;
  };
});

describe("встроенный мод оружия — при любом способе появления ствола", () => {
  it("купленное (не надетое) оружие получает мод установленным и без веса", async () => {
    const { item, list } = weaponOnActor({ equipped: false });
    await applyItemMechanics(item);
    const m = mods(list);
    expect(m.map(x => x.name)).toEqual(["Оптический Прицел"]);
    expect(m[0].system.installedOn).toBe("w-needle");
    expect(m[0].system.weight).toBe(0);
    expect(m[0].getFlag(FLAG, "grantedByItem")).toBe("w-needle");
  });

  it("выданное надетым — тоже ровно один мод", async () => {
    const { item, list } = weaponOnActor({ equipped: true });
    await applyItemMechanics(item);
    expect(mods(list)).toHaveLength(1);
  });

  it("перенос с другого актора (mechanicsApplied уже стоит) — недостающий мод досоздаётся", async () => {
    const { item, list } = weaponOnActor({ equipped: false, applied: ["g1", "e-scope"] });
    await applyItemMechanics(item);
    const m = mods(list);
    expect(m).toHaveLength(1);
    expect(m[0].system.installedOn).toBe("w-needle");
  });

  it("надели, сняли, надели — без дублей и без пропажи", async () => {
    const { item, list } = weaponOnActor({ equipped: false });
    await applyItemMechanics(item);
    item.system.equipped = true;
    await syncGrantedEquipment(item);
    item.system.equipped = false;
    await syncGrantedEquipment(item);
    expect(mods(list)).toHaveLength(1);
    item.system.equipped = true;
    await syncGrantedEquipment(item);
    await applyItemMechanics(item);
    expect(mods(list)).toHaveLength(1);
  });

  it("обычная (не встроенная) выдача оружия по-прежнему следует за «надето»", async () => {
    const entries = [{ id: "e-sling", kind: "equipment", equipSourceUuid: "Compendium.g.sling", equipSourceName: "Ремень", equipQty: 1 }];
    const { item, list } = weaponOnActor({ equipped: false, entries });
    await applyItemMechanics(item);
    expect(list.filter(i => i.type === "gear")).toHaveLength(0);
    item.system.equipped = true;
    await syncGrantedEquipment(item);
    expect(list.filter(i => i.type === "gear")).toHaveLength(1);
  });
});

describe("миграция: вернуть потерянные моды уже купленному оружию", () => {
  it("hasIntegralParts — только оружие с equipInstall в И-группе", async () => {
    const { hasIntegralParts } = await import("../../module/migrations/integral-weapon-mods.mjs");
    const inst = [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "equipment", equipInstall: true }] }];
    expect(hasIntegralParts({ id: "w", type: "weapon" }, inst)).toBe(true);
    expect(hasIntegralParts({ id: "w", type: "weapon" }, [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "equipment" }] }])).toBe(false);
    expect(hasIntegralParts({ id: "i", type: "implant" }, inst)).toBe(false);
    expect(hasIntegralParts({ id: "w", type: "weapon" }, [{ id: "g", operator: "OR", entries: inst[0].entries }])).toBe(false);
  });

  it("мод, снятый старой версией, возвращается один раз; повтор ничего не добавляет", async () => {
    const { migrateIntegralWeaponMods } = await import("../../module/migrations/integral-weapon-mods.mjs");
    const { actor, list } = weaponOnActor({ equipped: false, applied: ["g1", "e-scope"] });
    list.size = undefined;
    globalThis.game.actors = [actor];
    globalThis.game.scenes = [];
    const r1 = await migrateIntegralWeaponMods();
    expect(r1).toEqual({ fixed: 1, failed: 0 });
    expect(mods(list)).toHaveLength(1);
    const r2 = await migrateIntegralWeaponMods();
    expect(r2.fixed).toBe(0);
    expect(mods(list)).toHaveLength(1);
  });
});
