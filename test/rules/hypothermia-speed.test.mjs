// Аудит 25.12, порция 3, п.3: Гипотермия режет SPD (книга стр. 353 — A.b вдвое меньше).
// Эффект Черты делит A.b в фазе final, уже после расчёта движения, — расчёт делит сам.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { prepareMovementDerived } from "../../module/rules/character/movement.mjs";
import { hypothermiaItemData } from "../../module/combat/hypothermia.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";

const run = items => {
  const system = new ACTOR_DATA_MODELS.character({}).toObject();
  const a = { items, system, flags: {}, getFlag: () => undefined };
  prepareMovementDerived(a, system, { chars: system.characteristics, agBonus: 5, traitSizeMod: 0, traitSizeModNoSpd: 0, traitSpeedMod: 0 });
  return system.movement;
};

describe("Гипотермия и скорость", () => {
  it("SPD считается от A.b вдвое меньше (окр. вверх)", () => {
    const plain = run([]);
    const cold = run([hypothermiaItemData({ rounds: 1 })]);
    expect(cold.move).toBeLessThan(plain.move);
    // A.b 5 → 3: тот же SPD, что у героя с A.b 3.
    const system = new ACTOR_DATA_MODELS.character({}).toObject();
    prepareMovementDerived({ items: [], system, flags: {}, getFlag: () => undefined }, system,
      { chars: system.characteristics, agBonus: 3, traitSizeMod: 0, traitSizeModNoSpd: 0, traitSpeedMod: 0 });
    expect(cold.move).toBe(system.movement.move);
  });
});

describe("Гипотермия: движение за Ход не больше 2×SPD", () => {
  it("Натиск и Бег — не дальше 2×SPD уже уменьшенного (QA 25.12: A.b 4 → SPD 2, Бег 4 м, не 8)", () => {
    const system = new ACTOR_DATA_MODELS.character({}).toObject();
    const a = { items: [hypothermiaItemData({ rounds: 1 })], system, flags: {}, getFlag: () => undefined };
    prepareMovementDerived(a, system, { chars: system.characteristics, agBonus: 4, traitSizeMod: 0, traitSizeModNoSpd: 0, traitSpeedMod: 0 });
    expect(system.movement.halfMove).toBe(2);
    expect(system.movement.move).toBe(4);
    expect(system.movement.charge).toBe(4);
    expect(system.movement.run).toBe(4);
  });
  it("без Гипотермии Натиск и Бег обычные", () => {
    const m = run([]);
    expect(m.run).toBe(m.halfMove * 6);
  });
});
