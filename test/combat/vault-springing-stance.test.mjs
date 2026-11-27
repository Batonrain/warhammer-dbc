// test/combat/vault-springing-stance.test.mjs
//
// Пружинящая Стойка (книга, «Стойки»): «уменьшает свою SPD на 2 в расчете
// движения, но увеличивает на 2 в расчете Отскока». Вольт — действие
// движения, ему −2, и оно уже в halfMove (module/rules/character/movement.mjs).
// Прибавка +2 Отскоку — в combat/recoil-pool.mjs (test/combat/recoil-pool.test.mjs).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { vaultHalfMove } from "../../module/combat/movement-actions.mjs";

function actorWith(stance, halfMove) {
  return { system: { meleeStance: stance, movement: { halfMove } } };
}

describe("vaultHalfMove", () => {
  it("Пружинящая Стойка — тот же halfMove (−2 движения уже в нём), без прибавки", () => {
    expect(vaultHalfMove(actorWith("springing", 2))).toBe(2);
  });

  it("другая Стойка — halfMove не меняется", () => {
    expect(vaultHalfMove(actorWith("standard", 4))).toBe(4);
    expect(vaultHalfMove(actorWith("aggressive", 4))).toBe(4);
  });

  it("нет Стойки вовсе (undefined) — halfMove не меняется", () => {
    expect(vaultHalfMove({ system: { movement: { halfMove: 3 } } })).toBe(3);
  });
});
