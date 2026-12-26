// Длительный ремонт (Книга Пустоты v4, гл. VIII, V5-17).
import { describe, it, expect } from "vitest";
import { crewRepair, repairedNodeUpdates, ruggedRepair, dockRepairPlan } from "../../module/rules/ship-repair.mjs";

describe("длительный ремонт", () => {
  it("силами экипажа: Провалов не больше Успехов — 1d5 HI за успешную неделю (+Easy to Repair), не выше предела", () => {
    const weeks = [{ success: true, degrees: 2 }, { success: false, degrees: 1 }, { success: true, degrees: 1 }];
    expect(crewRepair(weeks, [4, 3], { hi: 10, hiMax: 40, easyToRepair: 2 })).toMatchObject({ ok: true, hi: 19, restored: 9 });
    expect(crewRepair(weeks, [5, 5], { hi: 35, hiMax: 40 })).toMatchObject({ ok: true, hi: 40, restored: 5 });
    expect(crewRepair([{ success: true, degrees: 1 }, { success: false, degrees: 3 }], [5], { hi: 10, hiMax: 40 })).toMatchObject({ ok: false, restored: 0 });
  });
  it("успешный ремонт возвращает повреждённые, обесточенные и разгерметизированные узлы, но не уничтоженные", () => {
    const nodes = [
      { id: "a", system: { status: "damaged" } }, { id: "b", system: { status: "unpowered" } },
      { id: "c", system: { status: "intact", depressurized: true } }, { id: "d", system: { status: "destroyed" } },
      { id: "e", system: { status: "intact" } }
    ];
    expect(repairedNodeUpdates(nodes).map(u => u._id)).toEqual(["a", "b", "c"]);
  });
  it("Грубый ремонт и доки", () => {
    expect(ruggedRepair({ system: { status: "destroyed" } }, true).ok).toBe(false);
    expect(ruggedRepair({ system: { status: "damaged" } }, true)).toMatchObject({ ok: true, update: { "system.status": "intact" } });
    expect(dockRepairPlan(12, 2)).toEqual({ tests: 3, testMod: -10, days: 12, extraDiceForNodes: "2d5" });
  });
});
