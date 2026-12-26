// Флотилии (Книга Пустоты v4, гл. VII, V5-12).
import { describe, it, expect } from "vitest";
import { crewSkill, crLevelIndex, orderEffect, SHIP_ORDERS, squadronProfile, massedFireBonus,
  squadronChainOk, npcLossLimit, npcCritResult } from "../../module/rules/ship-fleet.mjs";

describe("флотилии", () => {
  it("Выучка из поля экипажа: число или слово", () => {
    expect([crewSkill("Умелый (30)"), crewSkill("Ветераны"), crewSkill("Отборный"), crewSkill("Неумелый"), crewSkill("")]).toEqual([30, 50, 60, 20, 30]);
    expect([crLevelIndex(20), crLevelIndex(45), crLevelIndex(60)]).toEqual([0, 2, 4]);
  });
  it("шесть приказов, эффект по CR", () => {
    expect(Object.keys(SHIP_ORDERS)).toHaveLength(6);
    expect(orderEffect("targetLock", 50).text).toContain("+10 к DT, +20 на попадание");
    expect(orderEffect("allAhead", 60).text).toContain("+2d5 ПЕ");
    expect(orderEffect("damageControl", 40).text).toMatch(/3 хода.*Узлов\/пожаров: 4/);
  });
  it("эскадра: наименьший CR, наибольший бонус DT, наименьший MN", () => {
    expect(squadronProfile([{ crewRating: "Искусный (40)", detection: 25, manoeuvrability: 20 },
      { crewRating: "Умелый (30)", detection: 32, manoeuvrability: 10 }])).toEqual({ crSkill: 30, initBonus: 3, mn: 10 });
  });
  it("массированный огонь: +10 и +1 S за узел сверх первого", () => {
    expect([massedFireBonus(1), massedFireBonus(4)]).toEqual([{ hit: 0, strength: 0 }, { hit: 30, strength: 3 }]);
  });
  it("строй: цепь без прорех длиннее 3 ПЕ", () => {
    expect(squadronChainOk([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }])).toBe(true);
    expect(squadronChainOk([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 7, y: 0 }])).toBe(false);
  });
  it("НИП: допустимые потери и упрощённые криты", () => {
    expect([npcLossLimit(40, 30), npcLossLimit(120, 50, 100)]).toEqual([43, 100]);
    expect([npcCritResult(3).index, npcCritResult(9).index]).toEqual([3, 6]);
  });
});
