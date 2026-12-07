// test/rules/brotherhood-arms.test.mjs
//
// Пачка 3 «Намеренно за столом» (05.12). Дар Одержимого «Братство» (корбук стр. 131–132): «эти руки используют
//    WS, BS, S и A демона» — галочка «рукой демона» даёт разницу демон − хост,
//    рукопашный удар — S.b демона; без листа демона / без Проявления — ничего;
//    Подмена Двойного Духа не складывается с ней второй раз.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { brotherhoodArmRules, brotherhoodArmSb, BROTHERHOOD_ARM_RULE } from "../../module/rules/brotherhood-arms.mjs";

const gift = { type: "talent", name: "Brotherhood / Дар: Братство", system: {} };
const demon = { uuid: "D", system: { characteristics: {
  ws: { total: 55 }, bs: { total: 25 }, s: { total: 52, bonus: 5 }, ag: { total: 48 } } } };
const resolve = u => (u === "D" ? demon : null);
const host = ({ manifested = true, possessed = true, swapWs = false, items = [gift] } = {}) => ({
  items,
  system: {
    possessed, possession: { demonUuid: "D", manifested, swapWs },
    characteristics: { ws: { total: 40 }, bs: { total: 45 }, s: { total: 38, bonus: 3 }, ag: { total: 48 } }
  }
});
const rule = (h, ctx) => brotherhoodArmRules(h, ctx, resolve)[0];

describe("Дар «Братство»: рукой демона", () => {
  it("WS атаки рукой демона: +15 галочкой, в подписи — S.b демона", () => {
    const r = rule(host(), { kind: "attack", isMelee: true, char: "ws" });
    expect(r.id).toBe(BROTHERHOOD_ARM_RULE);
    expect(r.effects[0]).toMatchObject({ value: 15, askOnly: true });
    expect(r.effects[0].label).toContain("S.b демона 5");
  });
  it("BS и S — разница бывает и минусом; одинаковая A — галочки нет", () => {
    expect(rule(host(), { kind: "attack", char: "bs" }).effects[0].value).toBe(-20);
    expect(rule(host(), { kind: "skill", char: "s" }).effects[0].value).toBe(14);
    expect(brotherhoodArmRules(host(), { kind: "skill", char: "ag" }, resolve)).toEqual([]);
    expect(brotherhoodArmRules(host(), { kind: "skill", char: "int" }, resolve)).toEqual([]);
  });
  it("Подмена WS Двойного Духа уже включена — разницы нет, остаётся только S.b урона", () => {
    const r = rule(host({ swapWs: true }), { kind: "attack", isMelee: true, char: "ws" });
    expect(r.effects[0].value).toBe(0);
    expect(r.effects[0].label).toContain("уже подменён");
  });
  it("без Проявления, не Одержимый, без Дара, без листа демона — ничего", () => {
    const ctx = { kind: "attack", isMelee: true, char: "ws" };
    expect(brotherhoodArmRules(host({ manifested: false }), ctx, resolve)).toEqual([]);
    expect(brotherhoodArmRules(host({ possessed: false }), ctx, resolve)).toEqual([]);
    expect(brotherhoodArmRules(host({ items: [] }), ctx, resolve)).toEqual([]);
    expect(brotherhoodArmRules(host(), ctx, () => null)).toEqual([]);
  });
  it("S.b урона рукой демона: демона S.b, без Братства — null (свой S.b)", () => {
    expect(brotherhoodArmSb(host(), resolve)).toBe(5);
    expect(brotherhoodArmSb(host({ manifested: false }), resolve)).toBeNull();
  });
});
