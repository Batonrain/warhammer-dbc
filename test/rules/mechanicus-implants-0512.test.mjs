// test/rules/mechanicus-implants-0512.test.mjs
//
// Пачка В 05.12 — кнопки имплантов Кибернетики Механикум (core стр. 263–276):
//  • активация «до начала следующего Хода» (Шумовой Редуктор, Клеть, Якоря);
//  • Клеть Старца Таксиарха включена — себе вдвое, соседям в 3 м обычное;
//  • записи паков: Sonar Sense / «Якоря держат» — только включённые (Best.Q Редуктора — всегда);
//  • Якоря снимают штраф нестабильной платформы; Прогулочное Поле — Процесс 1⚙ в Ход;
//  • перезапуск Встроенного Рефрактора после перегрузки берёт 1⚡ и только с перегруженного щита.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { activationData, endsAtTurnStart } from "../../module/rules/item-activation.mjs";
import { haywireImplantReduction, cageSharedAmount, CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_ACTIVE_FLAG }
  from "../../module/rules/haywire-reduction.mjs";
import { isItemActive } from "../../module/apps/effects.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { unstablePlatformPenalty } from "../../module/rules/damage-talents.mjs";
import { implantProcessCost } from "../../module/rules/technomystic-talents.mjs";
import { registerRuleSource, clearRuleSources } from "../../module/rules/sources.mjs";
import { restartEmbeddedRefractor, useElderCage } from "../../module/combat/mechanicus-implants.mjs";

const MECH = "packs-src/implants/Адептус_Механикус/Кибернетика_Механикум/Прочее";
const ID = { noise: "MQI0M2kNxwBCwPp7", gyro: "NnWPvtKGkBLg1eXz", excursion: "iYN4M38ygqaGi7mD" };
const onActor = (k, quality, extra = {}) => {
  const d = packDocById(MECH, ID[k]);
  const flags = { ...d.flags, "warhammer-dbc": { ...(d.flags?.["warhammer-dbc"] ?? {}), installed: true, ...extra } };
  return { id: k, name: d.name, type: d.type, system: { ...d.system, quality }, flags, getFlag: (s, key) => flags?.[s]?.[key] };
};
const actor = { system: { geneSeed: {}, bio: { age: 0 } }, items: [] };
const flagsOf = item => rulesFromItemMechanics([item], isItemActive, actor).flatMap(r => r.effects ?? [])
  .filter(e => e?.kind === "grantFlag").map(e => e.target);
const ACTIVE = { activated: { combatId: "c1", at: 0, untilTurn: true } };

describe("активация «до начала следующего Хода»", () => {
  it("метка untilTurn ставится и в бою, и вне боя", () => {
    expect(activationData({ combatId: "c1", untilTurn: true })).toEqual({ combatId: "c1", at: 0, untilTurn: true });
    expect(activationData({ combatId: "", untilTurn: true })).toEqual({ combatId: "", at: 0, untilTurn: true });
  });
  it("снимает начало Хода в своём бою; включённое до боя — первый Ход в любом бою", () => {
    expect(endsAtTurnStart({ combatId: "c1", untilTurn: true }, "c1")).toBe(true);
    expect(endsAtTurnStart({ combatId: "c1", untilTurn: true }, "c2")).toBe(false);
    expect(endsAtTurnStart({ combatId: "", untilTurn: true }, "c2")).toBe(true);
    expect(endsAtTurnStart({ combatId: "c1" }, "c1")).toBe(false);
  });
});

describe("Клеть Старца Таксиарха включена", () => {
  const has = keys => k => keys.includes(k);
  it("себе вдвое (−4), соседям обычное (−2); выключенная соседям не даёт ничего", () => {
    expect(haywireImplantReduction(has([CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_ACTIVE_FLAG])).amount).toBe(4);
    expect(cageSharedAmount(has([CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_ACTIVE_FLAG]))).toBe(2);
    expect(cageSharedAmount(has([CAGE_TAXIARCH_FLAG]))).toBe(0);
  });
  it("соседская берётся, если больше своей, и не складывается с ней", () => {
    expect(haywireImplantReduction(has([]), { shared: 3 }).amount).toBe(3);
    expect(haywireImplantReduction(has([CAGE_TAXIARCH_FLAG]), { shared: 2 }).amount).toBe(2);
  });
});

describe("записи паков: возможность только у включённого импланта", () => {
  it("Шумовой Редуктор: Sonar Sense — включённый или Best.Q", () => {
    expect(flagsOf(onActor("noise", "common"))).not.toContain("trait.sonarSense");
    expect(flagsOf(onActor("noise", "common", ACTIVE))).toContain("trait.sonarSense");
    expect(flagsOf(onActor("noise", "best"))).toContain("trait.sonarSense");
  });
  it("Гироскопические Якоря: «держат платформу» только включённые", () => {
    expect(flagsOf(onActor("gyro", "common"))).not.toContain("implant.gyroscopicAnchors.stable");
    expect(flagsOf(onActor("gyro", "common", ACTIVE))).toContain("implant.gyroscopicAnchors.stable");
  });
});

describe("Якоря и нестабильная платформа", () => {
  beforeEach(() => {
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "t", when: {}, effects: [{ kind: "grantFlag", target: "implant.gyroscopicAnchors.stable" }] }]);
  });
  afterEach(() => clearRuleSources());
  it("штраф снят у любого класса оружия, без Якорей — как был", () => {
    expect(unstablePlatformPenalty({ items: [] }, { weaponClass: "heavy", base: -20 }).value).toBe(0);
    clearRuleSources();
    expect(unstablePlatformPenalty({ items: [] }, { weaponClass: "heavy", base: -20 }).value).toBe(-20);
  });
});

describe("Прогулочное Поле: Процесс 1⚙ в Ход", () => {
  const field = (quality, techActive) => ({ ...onActor("excursion", quality, { techActive }) });
  it("включённое — 1, Best.Q — даром, выключенное — 0", () => {
    expect(implantProcessCost({ items: [field("common", true)] })).toBe(1);
    expect(implantProcessCost({ items: [field("best", true)] })).toBe(0);
    expect(implantProcessCost({ items: [field("common", false)] })).toBe(0);
    // снятый/отключённый имплант (тумблера на вкладке уже нет) Процесс не берёт
    expect(implantProcessCost({ items: [{ ...field("common", true), getFlag: (s, k) => k === "disabled" || k === "techActive" || k === "installed" }] })).toBe(0);
  });
});

describe("Встроенный Рефрактор: перезапуск после перегрузки", () => {
  const setup = (status, energy) => {
    const updates = [];
    const shield = { type: "forcefield", flags: { "warhammer-dbc": { grantedByItem: "imp" } }, system: { status },
      update: async u => updates.push(["shield", u]) };
    const owner = { name: "Магос", system: { energy: { value: energy } }, items: [shield],
      update: async u => updates.push(["actor", u]) };
    return { item: { id: "imp", actor: owner }, updates };
  };
  it("перегруженный и есть ⚡ — списывает 1⚡ и выключает перегрузку", async () => {
    const { item, updates } = setup("overloaded", 2);
    expect(await restartEmbeddedRefractor(item)).toBeUndefined();
    expect(updates).toEqual([["actor", { "system.energy.value": 1 }], ["shield", { "system.status": "inactive" }]]);
  });
  it("не перегружен — отказ строкой, ничего не пишет", async () => {
    const { item, updates } = setup("active", 2);
    expect(typeof await restartEmbeddedRefractor(item)).toBe("string");
    expect(updates).toEqual([]);
  });
});

describe("Клеть Старца Таксиарха: обычная — только в свой Ход", () => {
  afterEach(() => { delete globalThis.game.combat; });
  it("в чужой Ход идущего боя — отказ строкой, флаг не ставится", async () => {
    const owner = { name: "Магос" }, other = { name: "Враг", uuid: "Actor.e" };
    globalThis.game.combat = { started: true, combatant: { actor: other, actorId: "e" } };
    let set = false;
    const item = { actor: owner, flags: {}, setFlag: async () => { set = true; } };
    expect(await useElderCage(item)).toMatch(/свой Ход/);
    expect(set).toBe(false);
  });
});
