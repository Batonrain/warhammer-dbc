// test/rules/venerable.test.mjs
//
// Venerable / Почтенный (Талант Дредноутов, Книга Машин стр. 58): после Избегания, от которого попадание всё равно
// прошло, — сторона с наибольшей бронёй, шасси/орудие → корпус, противник перебрасывает один бросок урона, берётся
// меньший. Система выбирает сама (все три выбора в пользу Дредноута).

import "../support/foundry-stub.mjs";
import { describe, it, expect, vi } from "vitest";
import {
  hasVenerable, venerableSide, venerableLocation, damageDieFaces, venerableRerollTotal, venerableMark, venerableApplies,
  VENERABLE_FLAG
} from "../../module/rules/venerable.mjs";

describe("Почтенный: чистая часть", () => {
  it("Талант по имени у пилота", () => {
    expect(hasVenerable({ items: [{ type: "talent", name: "Venerable / Почтенный" }] })).toBe(true);
    expect(hasVenerable({ items: [{ type: "trait", name: "Venerable" }] })).toBe(false);
  });

  it("сторона — с наибольшей бронёй", () => {
    expect(venerableSide({ front: 12, side: 10, rear: 8 })).toBe("front");
    expect(venerableSide({ front: 5, side: 14, rear: 8 })).toBe("side");
    expect(venerableSide({ front: 5, side: 5, rear: 9 })).toBe("rear");
  });

  it("шасси и орудие — в корпус, башня и корпус как есть", () => {
    expect(venerableLocation("Ходовая")).toBe("Корпус");
    expect(venerableLocation("Орудие")).toBe("Корпус");
    expect(venerableLocation("Башня")).toBe("Башня");
    expect(venerableLocation("Корпус")).toBe("Корпус");
  });

  it("переброс: те же кубики заново, прибавки остаются, берётся меньший", () => {
    expect(damageDieFaces("2d10+4")).toBe(10);
    expect(damageDieFaces("1d5+2")).toBe(5);
    expect(damageDieFaces("12")).toBe(10);
    expect(venerableRerollTotal(18, [9, 5], [2, 3])).toEqual({ first: 18, second: 9, kept: 9 });
    expect(venerableRerollTotal(8, [1, 3], [10, 10])).toEqual({ first: 8, second: 24, kept: 8 });
    // Урон удвоен до Поглощения (до масштаба 18 → 36): переброс считается от 18 и тоже удваивается.
    expect(venerableRerollTotal(36, [9, 5], [2, 3], { pre: 18, double: true, halve: false }))
      .toEqual({ first: 36, second: 18, kept: 18 });
    // Уполовинен (18 → 9): 18−14+5 = 9 → ⌈9/2⌉ = 5.
    expect(venerableRerollTotal(9, [9, 5], [2, 3], { pre: 18, double: false, halve: true }))
      .toEqual({ first: 9, second: 5, kept: 5 });
  });

  it("метка действует только на попадания своей атаки", () => {
    const f = venerableMark("atk1");
    expect(venerableApplies(f, "atk1")).toBe(true);
    expect(venerableApplies(f, "atk2")).toBe(false);
    expect(venerableApplies(f, "")).toBe(false);
    expect(venerableApplies(null, "atk1")).toBe(false);
  });
});

describe("Почтенный: обвязка", () => {
  const vehicle = flag => {
    const v = {
      name: "Дредноут", system: { armour: { front: 14, side: 10, rear: 8 } },
      flags: { "warhammer-dbc": flag ? { [VENERABLE_FLAG]: flag } : {} },
      getFlag: (s, k) => v.flags[s]?.[k],
      setFlag: vi.fn(async (s, k, val) => { v.flags[s][k] = val; })
    };
    return v;
  };

  it("после Избегания с прошедшими попаданиями — метка и строка; без Таланта или без попаданий — нет", async () => {
    const { venerableAfterEvasion } = await import("../../module/combat/venerable.mjs");
    const pilot = { name: "Пилот", items: [{ type: "talent", name: "Venerable / Почтенный" }] };
    const v = vehicle(null);
    expect(await venerableAfterEvasion(v, pilot, { attackId: "a1", remaining: 2 })).toContain("Лобовая");
    expect(v.flags["warhammer-dbc"][VENERABLE_FLAG]).toEqual({ attackId: "a1", rerollUsed: false });
    expect(await venerableAfterEvasion(vehicle(null), pilot, { attackId: "a1", remaining: 0 })).toBe("");
    expect(await venerableAfterEvasion(vehicle(null), { items: [] }, { attackId: "a1", remaining: 2 })).toBe("");
  });

  it("попадание этой атаки: лучшая сторона, корпус, переброс один раз", async () => {
    const { venerableAdjustHit } = await import("../../module/combat/venerable.mjs");
    const v = vehicle({ attackId: "a1", rerollUsed: false });
    const first = await venerableAdjustHit(v, { attackId: "a1", side: "rear", hitLocation: "Ходовая", rawDamage: 15, dmgDice: [7] });
    expect(first.data.side).toBe("front");
    expect(first.data.hitLocation).toBe("Корпус");
    expect(first.data.rawDamage).toBeLessThanOrEqual(15);
    expect(first.note).toMatch(/переброс урона 15/);
    const second = await venerableAdjustHit(v, { attackId: "a1", side: "rear", hitLocation: "Орудие", rawDamage: 15, dmgDice: [7] });
    expect(second.data.rawDamage).toBe(15);
    expect(second.note).not.toMatch(/переброс/);
    const other = await venerableAdjustHit(v, { attackId: "a2", side: "rear", hitLocation: "Орудие", rawDamage: 15 });
    expect(other.data.side).toBe("rear");
    expect(other.note).toBe("");
  });
});
