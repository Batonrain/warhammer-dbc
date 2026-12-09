// Темпормортис (core стр. 256) — rules/tempormortis.mjs.
import { describe, it, expect } from "vitest";
import {
  tempormortisMax, tempormortisCharges, tempormortisSpendFlag, holdAdd, holdStep,
  holdBreakReason, slowingHold, tempormortisRules, tempormortisActionReason, heldTempormortis
} from "../../module/rules/tempormortis.mjs";

const NS = "warhammer-dbc";
const H = 3600;
const watch = (quality = "common", charges = null, stored = false) => ({
  system: { quality, stored },
  flags: { [NS]: { tempormortis: true, ...(charges ? { tempormortisCharges: charges } : {}) } }
});
const holder = (items, hold = null, extraFlags = {}) => ({ uuid: "Actor.h", name: "Держащий", items,
  flags: { [NS]: { ...(hold ? { tempormortisHold: hold } : {}), ...extraFlags } } });
const tok = (x, y) => ({ x: x * 100, y: y * 100, width: 1, height: 1 });

describe("Темпормортис: заряды", () => {
  it("предел по Качеству: 1/3/5/7", () => {
    expect(["poor", "common", "good", "best"].map(q => tempormortisMax(watch(q)))).toEqual([1, 3, 5, 7]);
  });
  it("без флага — полный заряд; +1 в час, не выше предела", () => {
    expect(tempormortisCharges(watch(), 0)).toBe(3);
    const w = watch("common", { value: 0, since: 1000 });
    expect(tempormortisCharges(w, 1000 + H - 1)).toBe(0);
    expect(tempormortisCharges(w, 1000 + H)).toBe(1);
    expect(tempormortisCharges(w, 1000 + 10 * H)).toBe(3);
  });
  it("трата: с полного — отсчёт часа с момента траты; начатый час сохраняется", () => {
    expect(tempormortisSpendFlag(watch(), 500)).toEqual({ value: 2, since: 500 });
    // 1 заряд, полтора часа с since: сейчас 2, после траты 1 — следующий через полчаса.
    const w = watch("common", { value: 1, since: 0 });
    expect(tempormortisSpendFlag(w, 1.5 * H)).toEqual({ value: 1, since: H });
    expect(tempormortisSpendFlag(watch("poor", { value: 0, since: 0 }), 10)).toBeNull();
  });
});

describe("Темпормортис: срок удержания", () => {
  it("в чужой Ход — до конца следующего Хода держащего (1), в свой — 2", () => {
    expect(holdAdd(null, { attackerUuid: "A", attackerName: "Орк" }).holds).toEqual([{ attackerUuid: "A", attackerName: "Орк", ends: 1 }]);
    expect(holdAdd(null, { attackerUuid: "A" }, { ownTurn: true }).holds[0].ends).toBe(2);
  });
  it("повтор на того же не укорачивает, другой атакующий — отдельно", () => {
    const f = holdAdd(holdAdd(null, { attackerUuid: "A" }, { ownTurn: true }), { attackerUuid: "A" });
    expect(f.holds).toHaveLength(1);
    expect(f.holds[0].ends).toBe(2);
    expect(holdAdd(f, { attackerUuid: "B" }).holds).toHaveLength(2);
  });
  it("конец Хода держащего: 1 → снято, 2 → 1", () => {
    const { next, expired } = holdStep({ holds: [{ attackerUuid: "A", ends: 1 }, { attackerUuid: "B", ends: 2 }] });
    expect(expired.map(h => h.attackerUuid)).toEqual(["A"]);
    expect(next).toEqual({ holds: [{ attackerUuid: "B", ends: 1 }] });
    expect(holdStep({ holds: [{ attackerUuid: "A", ends: 1 }] }).next).toBeNull();
  });
});

describe("Темпормортис: обрыв и замедление", () => {
  const hold = { holds: [{ attackerUuid: "Actor.a", attackerName: "Орк", ends: 1 }] };
  const attacker = { uuid: "Actor.a", name: "Орк" };

  it("держится: часы при себе, в контакте", () => {
    const h = holder([watch()], hold);
    expect(holdBreakReason(h, { holderToken: tok(0, 0), attackerToken: tok(1, 0) })).toBe("");
    expect(slowingHold(attacker, [{ actor: h, token: tok(0, 0) }], { attackerToken: tok(1, 0) })?.holder).toBe(h);
  });
  it("обрыв: контакт разорван, часы убраны, поле Haywire", () => {
    expect(holdBreakReason(holder([watch()], hold), { holderToken: tok(0, 0), attackerToken: tok(3, 0) })).toMatch(/контакт/);
    expect(holdBreakReason(holder([watch("common", null, true)], hold))).toMatch(/выпущен/);
    expect(heldTempormortis(holder([watch("common", null, true)]))).toBeNull();
    expect(holdBreakReason(holder([watch()], hold, { haywireField: 2 }))).toMatch(/Haywire/);
    expect(slowingHold(attacker, [{ actor: holder([watch()], hold), token: tok(0, 0) }], { attackerToken: tok(5, 5) })).toBeNull();
  });
  it("без токенов контакт не проверяется; чужой атакующий не замедлен", () => {
    const h = holder([watch()], hold);
    expect(slowingHold(attacker, [{ actor: h }])).not.toBeNull();
    expect(slowingHold({ uuid: "Actor.x" }, [{ actor: h }])).toBeNull();
  });
  it("удержание другого боя не действует", () => {
    const h = holder([watch()], holdAdd(null, { attackerUuid: "Actor.a" }, { combatId: "C1" }));
    expect(slowingHold(attacker, [{ actor: h }], { combatId: "C1" })).not.toBeNull();
    expect(slowingHold(attacker, [{ actor: h }], { combatId: "C2" })).toBeNull();
  });
  it("правило: −10 на Избегания; причина отказа ОД", () => {
    const s = { holder: { name: "Держащий" }, hold: hold.holds[0] };
    const [rule] = tempormortisRules(s);
    expect(rule.effects[0]).toMatchObject({ kind: "rollBonus", target: "evasion", value: -10, auto: true });
    expect(tempormortisRules(null)).toEqual([]);
    expect(tempormortisActionReason(s)).toMatch(/Темпормортис/);
    expect(tempormortisActionReason(null)).toBe("");
  });
});
