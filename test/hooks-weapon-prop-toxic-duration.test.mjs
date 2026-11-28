// test/hooks-weapon-prop-toxic-duration.test.mjs
//
// Сверка core, пачка 2: Toxic (X) (05-01) — «получает Отравление на 1 Раунд за
// каждый нечётный Провал». Отравление не висит бессрочно: срок ведёт эффект
// со сроком (combat/condition-effects.mjs::applyConditionWithDuration).

import "./support/foundry-stub.mjs";
import { captured, resetCaptured } from "./support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";

const { _applyWeaponPropEffect } = await import("../module/hooks.mjs");

beforeEach(() => resetCaptured());

function target() {
  const created = [];
  const actor = {
    uuid: "Actor.tox1", name: "Цель", isOwner: true, type: "character",
    system: { characteristics: { t: { total: 30 } }, conditions: {}, patronGod: "" },
    effects: [],
    async update(changes) { captured.updates.push(changes); },
    async createEmbeddedDocuments(type, docs) { created.push(...docs); return docs; }
  };
  return { actor, created };
}

describe("Toxic: Отравление на 1 Раунд за нечётный Провал", () => {
  it("4 Провала → Отравление на 2 Раунда эффектом со сроком", async () => {
    const { actor, created } = target();
    globalThis.fromUuid = async () => actor;
    captured.dice = [60]; // 60 против Порога 30 → 4 Провала

    await _applyWeaponPropEffect({
      wpForceActorUuid: actor.uuid, wpLabel: "Токсичное", wpKey: "toxic",
      wpCondition: "poisoned", wpTestChar: "t", wpTestMod: "0",
      wpLevelPerDop: "odd", wpRounds: "1", wpDamage: ""
    });

    const eff = created.find(d => d.statuses?.includes("poisoned"));
    expect(eff?.duration).toMatchObject({ value: 2, units: "rounds" });
    expect(captured.chat.at(-1)?.content ?? "").toContain("Отравление (раундов: 2)");
  });
});

describe("Concussive: на S.b+ Провалов цель ещё и Сбита с ног", () => {
  function stunTarget(sb) {
    const actor = {
      uuid: "Actor.con1", name: "Цель", isOwner: true, type: "character",
      system: { characteristics: { t: { total: 30 }, s: { bonus: sb } }, conditions: {}, patronGod: "" },
      effects: [],
      async update(changes) { captured.updates.push(changes); },
      async createEmbeddedDocuments(type, docs) { captured.updates.push({ created: docs }); return docs; }
    };
    globalThis.fromUuid = async () => actor;
    return actor;
  }
  const ds = (uuid) => ({
    wpForceActorUuid: uuid, wpLabel: "Оглушающее", wpKey: "concussive",
    wpCondition: "stunned", wpTestChar: "t", wpTestMod: "0", wpLevelPerDop: "1", wpRounds: "1"
  });
  const proneSet = () => captured.updates.some(u => u["system.conditions.prone"] === true);

  it("4 Провала при S.b 4 — Оглушение и Сбит с ног", async () => {
    const a = stunTarget(4);
    captured.dice = [60];
    await _applyWeaponPropEffect(ds(a.uuid));
    expect(proneSet()).toBe(true);
  });

  it("4 Провала при S.b 5 — только Оглушение", async () => {
    const a = stunTarget(5);
    captured.dice = [60];
    await _applyWeaponPropEffect(ds(a.uuid));
    expect(proneSet()).toBe(false);
    expect(captured.updates.some(u => "system.conditions.stunnedRounds" in u)).toBe(true);
  });
});

describe("Grav: тест S−(20×Размер)−(3×AP торса), Размер 4+ иммунен", async () => {
  const { gravTestMod } = await import("../module/hooks.mjs");
  it("Размер 1, AP торса 8 → −44", () => {
    expect(gravTestMod({ system: { size: 1, absorption: { body: 12, toughnessBonus: 4 } } })).toBe(-44);
  });
  it("человек без брони → 0", () => {
    expect(gravTestMod({ system: { size: 0, absorption: { body: 3, toughnessBonus: 3 } } })).toBe(0);
  });
  it("Размер 4 — иммунитет, теста нет", async () => {
    const actor = {
      uuid: "Actor.g4", name: "Великан", isOwner: true, type: "character",
      system: { size: 4, characteristics: { s: { total: 50 } }, conditions: {} },
      async update(c) { captured.updates.push(c); }
    };
    globalThis.fromUuid = async () => actor;
    await _applyWeaponPropEffect({ wpForceActorUuid: actor.uuid, wpLabel: "Грав", wpKey: "grav", wpKind: "grav", wpTestChar: "s" });
    expect(captured.chat.at(-1)?.content ?? "").toContain("иммунны");
    expect(captured.updates).toHaveLength(0);
  });
});
