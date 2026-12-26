// Одержимые узлы (Книга Пустоты v4, гл. XI, V5-26).
import { describe, it, expect } from "vitest";
import { possessedNodeMax, possessedTraitPoints, possessedTraitCost, possessedRecoveryCheck, POSSESSED_NODE_TRAITS } from "../../module/rules/ship-possessed.mjs";

describe("одержимые узлы", () => {
  it("предел — DP.b., у Демонического корабля нет", () => {
    expect([possessedNodeMax(37), possessedNodeMax(100, true)]).toEqual([3, Infinity]);
  });
  it("очки черт: основа + DP.b. + Inf.b.; цена по демону", () => {
    expect(possessedTraitPoints({ base: 4, dp: 45, inf: 33 })).toBe(11);
    expect([possessedTraitCost("mystery", "U"), possessedTraitCost("mystery", "T"), possessedTraitCost("regeneration", "N")]).toEqual([3, 1, 4]);
    expect(POSSESSED_NODE_TRAITS).toHaveLength(14);
  });
  it("восстановление против DP, Регенерация в варпе +10", () => {
    expect([possessedRecoveryCheck(40, 40), possessedRecoveryCheck(48, 40), possessedRecoveryCheck(48, 40, { inWarp: true })]).toEqual([true, false, true]);
  });
});
