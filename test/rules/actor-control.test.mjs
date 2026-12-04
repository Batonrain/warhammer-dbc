// test/rules/actor-control.test.mjs
import { describe, it, expect } from "vitest";
import {
  controlOf, isControlExpired, controllerUuidOf, buildControlFlag,
  establishControl, releaseControl, releaseControlOnCombatEnd, sweepExpiredControl
} from "../../module/rules/actor-control.mjs";

/** Актор с getFlag/setFlag/unsetFlag хранилищем — тот же приём, что attacker() в test/combat/defense.test.mjs. */
function mockActor(overrides = {}) {
  const store = {};
  const actor = { ...overrides };
  actor.getFlag = (scope, key) => store[`${scope}.${key}`];
  actor.setFlag = async (scope, key, value) => { store[`${scope}.${key}`] = value; };
  actor.unsetFlag = async (scope, key) => { delete store[`${scope}.${key}`]; };
  return actor;
}

describe("buildControlFlag", () => {
  it("permanent — без unit/дедлайнов", () => {
    const flag = buildControlFlag("Actor.ctrl", { permanent: true, unit: "round", durationValue: 5 });
    expect(flag).toEqual({ controllerUuid: "Actor.ctrl", sourceItemUuid: "", permanent: true, unit: "" });
  });
  it("worldTime — expiresAt = worldTime + durationValue", () => {
    const flag = buildControlFlag("Actor.ctrl", { unit: "worldTime", durationValue: 3600, worldTime: 1000, sourceItemUuid: "Item.x" });
    expect(flag).toMatchObject({ controllerUuid: "Actor.ctrl", sourceItemUuid: "Item.x", permanent: false, unit: "worldTime", expiresAt: 4600 });
  });
  it("round — combatId + expiresAtRound относительно текущего Раунда", () => {
    const flag = buildControlFlag("Actor.ctrl", { unit: "round", durationValue: 3, combat: { id: "c1", round: 2 } });
    expect(flag).toMatchObject({ unit: "round", combatId: "c1", expiresAtRound: 5 });
  });
  it("battle — только combatId, без числового дедлайна", () => {
    const flag = buildControlFlag("Actor.ctrl", { unit: "battle", combat: { id: "c1", round: 2 } });
    expect(flag).toMatchObject({ unit: "battle", combatId: "c1" });
    expect(flag.expiresAt).toBeUndefined();
    expect(flag.expiresAtRound).toBeUndefined();
  });
});

describe("isControlExpired", () => {
  it("нет флага — истёк (не контролируется)", () => {
    expect(isControlExpired(null)).toBe(true);
  });
  it("permanent — никогда не истекает", () => {
    expect(isControlExpired({ permanent: true })).toBe(false);
  });
  it("battle — никогда не истекает сравнением (снимается хуком отдельно)", () => {
    expect(isControlExpired({ unit: "battle", combatId: "c1" })).toBe(false);
  });
  it("worldTime — истекает по дедлайну (переиспользует isTempGrantExpired)", () => {
    const control = { unit: "worldTime", expiresAt: 1000 };
    expect(isControlExpired(control, { worldTime: 999 })).toBe(false);
    expect(isControlExpired(control, { worldTime: 1000 })).toBe(true);
  });
  it("round — истекает по Раунду того же боя, другой/нет боя — истёк сразу", () => {
    const control = { unit: "round", combatId: "c1", expiresAtRound: 5 };
    expect(isControlExpired(control, { combat: { id: "c1", round: 5 } })).toBe(false);
    expect(isControlExpired(control, { combat: { id: "c1", round: 6 } })).toBe(true);
    expect(isControlExpired(control, { combat: { id: "c2", round: 1 } })).toBe(true);
    expect(isControlExpired(control, {})).toBe(true);
  });
});

describe("временный контроль поверх постоянного", () => {
  const host = () => {
    const flags = {};
    return { getFlag: (_s, k) => flags[k] ?? null,
      setFlag: async (_s, k, v) => { const [a, b] = k.split("."); if (b) flags[a] = { ...flags[a], [b]: v }; else flags[k] = { ...flags[k], ...v }; },
      unsetFlag: async (_s, k) => { delete flags[k]; } };
  };
  it("Принуждение снято — Одержимость вернулась; вышел сам демон — не возвращается", async () => {
    const t = host();
    await establishControl(t, "Actor.daemon", { permanent: true, extra: { kind: "possession" } });
    await establishControl(t, "Actor.ally", { extra: { kind: "compel" } });
    expect(controlOf(t)).toMatchObject({ kind: "compel", prev: { kind: "possession", controllerUuid: "Actor.daemon" } });
    await releaseControl(t);
    expect(controlOf(t)).toMatchObject({ kind: "possession", controllerUuid: "Actor.daemon" });
    await establishControl(t, "Actor.ally", { extra: { kind: "compel" } });
    await releaseControl(t, { kind: "possession" });
    expect(controlOf(t)).toMatchObject({ kind: "compel", prev: null });
    await releaseControl(t);
    expect(controlOf(t)).toBe(null);
  });
});

describe("establishControl / releaseControl / controllerUuidOf", () => {
  it("установить и снять контроль", async () => {
    const target = mockActor();
    await establishControl(target, "Actor.ctrl", { permanent: true, sourceItemUuid: "Item.wire" });
    expect(controllerUuidOf(target)).toBe("Actor.ctrl");
    expect(controlOf(target)).toMatchObject({ controllerUuid: "Actor.ctrl", sourceItemUuid: "Item.wire" });

    await releaseControl(target);
    expect(controllerUuidOf(target)).toBe(null);
  });

  it("controllerUuidOf — null, если контроль истёк, хотя флаг физически ещё на месте", async () => {
    const target = mockActor();
    await establishControl(target, "Actor.ctrl", { unit: "worldTime", durationValue: 100, worldTime: 0 });
    expect(controllerUuidOf(target, { worldTime: 50 })).toBe("Actor.ctrl");
    expect(controllerUuidOf(target, { worldTime: 200 })).toBe(null);
  });
});

describe("releaseControlOnCombatEnd", () => {
  it("снимает только unit:battle этого же боя, остальных не трогает", async () => {
    const battleTarget = mockActor();
    await establishControl(battleTarget, "Actor.a", { unit: "battle", combat: { id: "c1", round: 1 } });
    const otherBattleTarget = mockActor();
    await establishControl(otherBattleTarget, "Actor.b", { unit: "battle", combat: { id: "c2", round: 1 } });
    const permanentTarget = mockActor();
    await establishControl(permanentTarget, "Actor.c", { permanent: true });

    const combat = { id: "c1", combatants: [
      { actor: battleTarget }, { actor: otherBattleTarget }, { actor: permanentTarget }
    ] };
    await releaseControlOnCombatEnd(combat);

    expect(controllerUuidOf(battleTarget)).toBe(null);
    expect(controllerUuidOf(otherBattleTarget)).toBe("Actor.b"); // другой бой — не тронут
    expect(controllerUuidOf(permanentTarget)).toBe("Actor.c");   // permanent — не тронут
  });
});

describe("sweepExpiredControl", () => {
  it("снимает истёкший worldTime-контроль", async () => {
    const target = mockActor();
    await establishControl(target, "Actor.a", { unit: "worldTime", durationValue: 100, worldTime: 0 });
    await sweepExpiredControl(target, { worldTime: 200 });
    expect(controllerUuidOf(target)).toBe(null);
  });
  it("не трогает permanent/battle/еще-не-истёкший", async () => {
    const permanentTarget = mockActor();
    await establishControl(permanentTarget, "Actor.a", { permanent: true });
    await sweepExpiredControl(permanentTarget, { worldTime: 999999 });
    expect(controllerUuidOf(permanentTarget)).toBe("Actor.a");

    const notYet = mockActor();
    await establishControl(notYet, "Actor.a", { unit: "worldTime", durationValue: 100, worldTime: 0 });
    await sweepExpiredControl(notYet, { worldTime: 50 });
    expect(controllerUuidOf(notYet)).toBe("Actor.a");
  });
});
