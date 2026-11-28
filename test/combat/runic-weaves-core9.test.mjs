// test/combat/runic-weaves-core9.test.mjs
//
// core-9 (книга «VI. Мистика», стр. 433–434): рунические вязи, срабатывающие
// в бою и при манифестации.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";

const { _applyWeaponPropEffect } = await import("../../module/hooks.mjs");

/** Вязь, нанесённая «на технику» — активна самим фактом владения (носитель не нужен тесту). */
export const weaveWith = key => ({
  id: "w-" + key, name: key, type: "runicWeave", system: { installedOnType: "vehicle" },
  flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND",
    entries: [{ id: "e", kind: "capability", capabilityKey: key, when: {} }] }] } }
});

beforeEach(() => resetCaptured());

describe("Глоток Реальности: провал против Hallucinogenic — второй шанс тестом W+0", () => {
  const target = items => {
    const system = { characteristics: { t: { total: 40 }, wp: { total: 50 } }, conditions: {}, wounds: { value: 20, max: 20, critical: 0 } };
    return {
      uuid: "Actor.h1", name: "Цель", isOwner: true, type: "character", system, items, flags: {},
      getFlag: () => undefined, getActiveTokens: () => [],
      update: async changes => {
        captured.updates.push(changes);
        for (const [k, v] of Object.entries(changes)) if (k.startsWith("system.conditions.")) system.conditions[k.slice(18)] = v;
      }
    };
  };
  const ds = { wpForceActorUuid: "Actor.h1", wpLabel: "Галлюциногенное", wpKey: "hallucinogenic",
    wpCondition: "hallucinogenic", wpTestChar: "t", wpTestMod: "-10" };

  it("с вязью: T провален (90), W+0 пройден (20 ≤ 50) — считается, что прошёл, галлюцинаций нет", async () => {
    const a = target([weaveWith("runicWeave.sipOfReality")]);
    globalThis.fromUuid = async () => a;
    captured.dice = [90, 20];
    await _applyWeaponPropEffect(ds);
    expect(a.system.conditions.hallucinogenic).toBeFalsy();
    expect(captured.chat.at(-1).content).toContain("Глоток Реальности");
  });

  it("с вязью: W+0 тоже провален — галлюцинации наложены", async () => {
    const a = target([weaveWith("runicWeave.sipOfReality")]);
    globalThis.fromUuid = async () => a;
    captured.dice = [90, 80, 5];
    await _applyWeaponPropEffect(ds);
    expect(a.system.conditions.hallucinogenic).toBeTruthy();
  });

  it("без вязи второго шанса нет", async () => {
    const a = target([]);
    globalThis.fromUuid = async () => a;
    captured.dice = [90, 5];   // T провален, сразу 1d10 природы галлюцинации
    await _applyWeaponPropEffect(ds);
    expect(a.system.conditions.hallucinogenic).toBeTruthy();
    expect(captured.chat.at(-1).content).not.toContain("Глоток Реальности");
  });
});
