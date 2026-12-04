// test/rules/pariah-scar.test.mjs
//
// 597-r3, Пария (core, Субрасы Людей): «Эти Раны [от касания] нельзя залечить
// психосилами, демоническими дарами, ритуалами или чародейскими эликсирами»;
// «в Пустоте не могут использовать Очки Бесчестия или Очки Судьбы» — и для
// цены способности Конструктора (combat/capability-cost.mjs).
//
// Счётчик ран касания — флаг pariahScar (rules/null-zones.mjs): сверхъестественное
// лечение восстанавливает только недостающее сверх него; обычное лечение
// затягивает прочие раны первыми, счётчик ужимается до недостающих.

import "../support/foundry-stub.mjs";
import { resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { registerRuleSource, clearRuleSources } from "../../module/rules/sources.mjs";
import { PREDICATES } from "../../module/rules/predicates.mjs";
import {
  PARIAH_VOID, PARIAH_SCAR_FLAG, woundsMissing, pariahScarOf, supernaturalHealAllowed,
  mixedHealAllowed, pariahScarAfterTouch, pariahScarAfterWoundsChange
} from "../../module/rules/null-zones.mjs";
import { healActor } from "../../module/combat/heal-target.mjs";
import { capabilityCostGate } from "../../module/combat/capability-cost.mjs";

const sys = (value, max = 20, critical = 0) => ({ wounds: { value, max, critical } });

function patient({ value = 10, max = 20, critical = 0, scar = 0 } = {}) {
  const flags = { [PARIAH_SCAR_FLAG]: scar };
  const a = {
    id: "p", uuid: "Actor.p", name: "Демон", items: [], type: "npc",
    system: { wounds: { value, max, critical }, fate: { value: 2, max: 3 }, conditions: {}, characteristics: {} },
    getFlag: (_ns, k) => flags[k], setFlag: async (_ns, k, v) => { flags[k] = v; },
    update: async d => {
      for (const [path, v] of Object.entries(d)) {
        const keys = path.split(".");
        let n = a;
        for (const k of keys.slice(0, -1)) n = (n[k] ??= {});
        n[keys.at(-1)] = v;
      }
      return d;
    }
  };
  return a;
}

beforeEach(() => { resetCaptured(); game.time = { worldTime: 0 }; });

describe("арифметика счётчика ран касания", () => {
  it("недостающие Раны считают Критические", () => {
    expect(woundsMissing(sys(10))).toBe(10);
    expect(woundsMissing(sys(0, 20, 3))).toBe(23);
    expect(woundsMissing(undefined)).toBe(0);
  });

  it("счётчик не больше недостающих", () => {
    expect(pariahScarOf(8, 5)).toBe(5);
    expect(pariahScarOf(3, 5)).toBe(3);
    expect(pariahScarOf(undefined, 5)).toBe(0);
  });

  it("сверхъестественное лечит только недостающее сверх ран касания", () => {
    // Не хватает 10, из них 6 — касание: сила лечит не больше 4.
    expect(supernaturalHealAllowed(sys(10), 6, 7)).toEqual({ allowed: 4, blocked: 3 });
    expect(supernaturalHealAllowed(sys(10), 0, 7)).toEqual({ allowed: 7, blocked: 0 });
    expect(supernaturalHealAllowed(sys(10), 10, 5)).toEqual({ allowed: 0, blocked: 5 });
  });

  it("смешанное лечение: обычная часть первой, сила — сверх ран касания", () => {
    // Не хватает 10, касание 6; отдых 3 + сила 5: после отдыха не хватает 7, сила лечит 1.
    expect(mixedHealAllowed(sys(10), 6, 3, 5)).toEqual({ heal: 4, blocked: 4 });
    expect(mixedHealAllowed(sys(10), 0, 3, 5)).toEqual({ heal: 8, blocked: 0 });
  });

  it("касание копит реально потерянный запас здоровья", () => {
    expect(pariahScarAfterTouch(0, { currentWounds: 10, currentCritical: 0, newWounds: 2, newCritical: 0 })).toBe(8);
    expect(pariahScarAfterTouch(3, { currentWounds: 2, currentCritical: 0, newWounds: 0, newCritical: 4 })).toBe(9);
    // Божественная Защита: Раны не изменились — счётчик тот же.
    expect(pariahScarAfterTouch(2, { currentWounds: 5, currentCritical: 0, newWounds: 5, newCritical: 0 })).toBe(2);
  });

  it("правка Ран ужимает счётчик до недостающих; урон не трогает", () => {
    expect(pariahScarAfterWoundsChange(sys(10), 6, { value: 17 })).toBe(3);
    expect(pariahScarAfterWoundsChange(sys(10), 6, { value: 20 })).toBe(0);
    expect(pariahScarAfterWoundsChange(sys(10), 6, { value: 5 })).toBe(null);
    expect(pariahScarAfterWoundsChange(sys(10), 0, { value: 20 })).toBe(null);
  });
});

describe("healActor: supernatural", () => {
  it("сила не лечит раны касания; карточке — строка", async () => {
    const p = patient({ value: 10, scar: 6 });
    const res = await healActor(p, 7, { supernatural: true });
    expect(res.applied).toBe(4);
    expect(res.pariahBlocked).toBe(3);
    expect(p.system.wounds.value).toBe(14);
    expect(res.pariahNote).toMatch(/касания Парии/);
  });

  it("обычное лечение счётчика не видит", async () => {
    const p = patient({ value: 10, scar: 6 });
    const res = await healActor(p, 7);
    expect(res.applied).toBe(7);
    expect(res.pariahNote).toBe("");
  });

  it("без счётчика сверхъестественное лечит как прежде", async () => {
    const p = patient({ value: 10, scar: 0 });
    expect((await healActor(p, 7, { supernatural: true })).applied).toBe(7);
  });
});

describe("цена способности в Пустоте Парии", () => {
  beforeEach(() => {
    PREDICATES.actorName ??= (actor, ctx, value) => actor?.name === value;
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "test.void", when: { actorName: "Демон" }, effects: [{ kind: "grantFlag", target: PARIAH_VOID }] }]);
  });
  afterEach(() => { clearRuleSources(); delete PREDICATES.actorName; });

  it("Бесчестие и Судьба гаснут в Пустоте, вне Пустоты — нет", () => {
    const inVoid = patient();
    expect(capabilityCostGate(inVoid, { pool: "infamy", amount: 1 })).toMatchObject({ disabled: true });
    expect(capabilityCostGate(inVoid, { pool: "fate", amount: 1 }).title).toMatch(/Пустоте Парии/);
    const outside = { ...patient(), name: "Другой" };
    expect(capabilityCostGate(outside, { pool: "infamy", amount: 1 }).disabled).toBe(false);
  });

  it("Боль Друкхари Пустота не гасит", () => {
    expect(capabilityCostGate(patient(), { pool: "pain", amount: 1 }).disabled).toBe(false);
  });
});
