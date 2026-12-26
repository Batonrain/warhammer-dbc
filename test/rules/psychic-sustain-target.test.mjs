// test/rules/psychic-sustain-target.test.mjs
//
// module/rules/psychic-sustain-target.mjs — «я текущая цель чьей-то
// поддерживаемой психосилы с записью target:<флаг>». До wdbc-4a92 тестов у
// источника не было вовсе, а условие записи (entry.when) игнорировалось: в
// отличие от обычных записей Конструктора, условная target:-запись сработала
// бы безусловно. Условие проверяется по владельцу силы — тот же приём, что
// у любой записи предмета (rules/mech-when.mjs::entryWhenOk).

import { describe, it, expect, afterEach } from "vitest";
import { psychicSustainTargetRules } from "../../module/rules/psychic-sustain-target.mjs";

const power = ({ sustained = true, target = "Actor.target", when = {} } = {}) => ({
  uuid: "Actor.caster.Item.p1", name: "Покров", type: "psychicPower",
  system: { isSustained: sustained, sustainedTargetUuid: target },
  flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
    { id: "e1", kind: "capability", capabilityKey: "target:psyShield", when }
  ] }] } }
});

const caster = (items, system = {}) => ({ uuid: "Actor.caster", items, system });
const target = { uuid: "Actor.target" };

afterEach(() => { delete globalThis.game; });

describe("psychicSustainTargetRules", () => {
  it("цель поддерживаемой силы получает флаг записи target:", () => {
    globalThis.game = { actors: [caster([power()])] };
    const rules = psychicSustainTargetRules(target);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects).toEqual([{ kind: "grantFlag", target: "psyShield" }]);
  });

  it("сила врага-токена (несвязанный актор сцены) тоже даёт флаг — аудит 25.12, баг 6", () => {
    const prevCanvas = globalThis.canvas;
    globalThis.canvas = { scene: { tokens: [{ actorLink: false, actor: caster([power()]) }] } };
    globalThis.game = { actors: [] };
    try { expect(psychicSustainTargetRules(target)).toHaveLength(1); } finally { globalThis.canvas = prevCanvas; }
  });

  it("сила не поддерживается или нацелена на другого — ничего", () => {
    globalThis.game = { actors: [caster([power({ sustained: false }), power({ target: "Actor.other" })])] };
    expect(psychicSustainTargetRules(target)).toEqual([]);
  });

  it("условие записи не выполнено у владельца силы — флага нет (wdbc-4a92)", () => {
    globalThis.game = { actors: [caster([power({ when: { requireRage: true } })], { inRage: false })] };
    expect(psychicSustainTargetRules(target)).toEqual([]);
  });

  it("условие выполнено — флаг есть", () => {
    globalThis.game = { actors: [caster([power({ when: { requireRage: true } })], { inRage: true })] };
    expect(psychicSustainTargetRules(target)).toHaveLength(1);
  });

  // core-6 6c: записи «на цель» (onTarget) — модификатор теста и переброс цели,
  // у поддерживаемой силы и у силы со сроком, на всех целях каста (Изменение (X)).
  const onTargetPower = ({ sustained = false, timed = true, targets = ["Actor.target", "Actor.t2"] } = {}) => ({
    uuid: "Actor.caster.Item.luck", name: "Удача", type: "psychicPower",
    system: { isSustained: sustained, sustainedTargetUuid: "", sustainedEpr: 4 },
    flags: { "warhammer-dbc": {
      psyTargets: targets,
      ...(timed ? { psyTimed: { unit: "worldTime", expiresAt: 999999 } } : {}),
      mechanics: [{ id: "g", operator: "AND", entries: [
        { id: "e1", kind: "testMod", onTarget: true, modScope: "morale", modValueMode: "charBonus",
          modCharBonus: "pr", modCharBonusMultiplier: 5, label: "Вдохновение" },
        { id: "e2", kind: "testMod", modScope: "all", modValueMode: "flat", value: 10, label: "владельцу" }
      ] }] } }
  });

  it("сила со сроком: каждая цель каста получает записи onTarget, но не записи владельца", () => {
    globalThis.game = { actors: [caster([onTargetPower()])], time: { worldTime: 10 } };
    const rules = psychicSustainTargetRules({ uuid: "Actor.t2" });
    expect(rules).toHaveLength(1);
    expect(rules[0].label).toBe("Вдохновение");
    expect(rules[0].effects[0].kind).toBe("rollBonus");
  });

  it("срок истёк и не поддерживается — ничего; не цель — ничего", () => {
    globalThis.game = { actors: [caster([onTargetPower({ timed: false })])], time: { worldTime: 10 } };
    expect(psychicSustainTargetRules(target)).toEqual([]);
    globalThis.game = { actors: [caster([onTargetPower()])], time: { worldTime: 10 } };
    expect(psychicSustainTargetRules({ uuid: "Actor.other" })).toEqual([]);
  });

  // core-6 6b: у силы-ауры записи «на цель» действуют на всех в радиусе (флаг aura,
  // радиус уже от эPR каста — apps/mechanics.mjs::syncAuraFlag), по диспозиции.
  const tok = (x, disposition) => ({ x, y: 0, width: 1, height: 1, elevation: 0, disposition });
  const auraPower = {
    uuid: "Actor.caster.Item.sword", name: "Праведный Меч", type: "psychicPower",
    system: { isSustained: true, sustainedEpr: 4 },
    flags: { "warhammer-dbc": { aura: { radius: 10, affects: "allies", includesSelf: true },
      mechanics: [{ id: "g", operator: "AND", entries: [
        { id: "e1", kind: "testMod", onTarget: true, modScope: "vsExorcism", modValueMode: "charBonus",
          modCharBonus: "pr", modCharBonusMultiplier: 5, label: "Праведный Меч" }
      ] }] } }
  };
  const auraWorld = () => {
    const c = { uuid: "Actor.caster", items: [auraPower], system: {}, getActiveTokens: () => [tok(0, 1)] };
    globalThis.game = { actors: [c], scenes: { viewed: { grid: { size: 100, distance: 1 } } } };
    return c;
  };
  const near = (x, d) => ({ uuid: `Actor.${x}`, getActiveTokens: () => [tok(x * 100, d)] });

  it("аура: союзник в радиусе получает запись, вне радиуса и враг — нет, сам — по includesSelf", () => {
    const c = auraWorld();
    expect(psychicSustainTargetRules(near(5, 1))).toHaveLength(1);
    expect(psychicSustainTargetRules(near(30, 1))).toEqual([]);
    expect(psychicSustainTargetRules(near(5, -1))).toEqual([]);
    expect(psychicSustainTargetRules(c)).toHaveLength(1);
  });

  it("вне игры (нет game) — молчит", () => {
    expect(psychicSustainTargetRules(target)).toEqual([]);
  });
});
