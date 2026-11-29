// test/rules/crit-speed.test.mjs — SPD после Критического Эффекта (core-14 п.8):
// «SPD уменьшена вдвое (окр.▼)», «уменьшается до 1», «уменьшает SPD на 1» на листе.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";

function movement(critPenalties) {
  const system = new ACTOR_DATA_MODELS.character({}).toObject();
  system.characteristics.ag.base = 40;   // A.b 4 → SPD 4
  const list = [];
  list.get = () => null;
  const flags = { "warhammer-dbc": { critPenalties } };
  const actor = { type: "character", name: "Хромой", system, items: list, flags,
    getFlag: (ns, k) => flags[ns]?.[k] };
  WarhammerActor.prototype.prepareDerivedData.call(actor);
  return system.movement;
}

describe("скорость после крита", () => {
  it("без крита — базовое; «вдвое» — SPD вдвое, остальное ×2/×3/×6", () => {
    const base = movement([]);
    const half = movement([{ scope: "spdHalf", turnsLeft: 2 }]);
    expect(half.halfMove).toBe(Math.max(0.5, Math.floor(base.halfMove / 2)));
    expect(half.run).toBe(half.halfMove * 6);
  });
  it("«SPD до 1, пока перелом не вылечен» держится без срока", () => {
    expect(movement([{ scope: "spdOne", untilHealed: true }]).halfMove).toBe(1);
  });
  it("срок вышел — скорость вернулась", () => {
    expect(movement([{ scope: "spdHalf", turnsLeft: 0 }]).halfMove).toBe(movement([]).halfMove);
  });
});
