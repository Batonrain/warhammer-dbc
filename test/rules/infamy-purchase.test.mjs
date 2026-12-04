// test/rules/infamy-purchase.test.mjs
//
// core-10 п.2 (стр. 437): «1 Inf за 100 xp… Тратой опыта Inf нельзя поднимать выше 45».

import { describe, it, expect } from "vitest";
import { infamyBuyGate, infamyBuyUpdate, infamyRefundUpdate, infamyXpSpent } from "../../module/rules/infamy-purchase.mjs";

const actor = ({ total = 30, base = 30, current = 500, bought = 0, drugMod = 0 } = {}) =>
  ({ system: { characteristics: { inf: { total, base, drugMod } }, experience: { current, infamyBought: bought } } });

describe("покупка Бесчестия за опыт", () => {
  it("Inf 44 — можно, 45 — уже нельзя", () => {
    expect(infamyBuyGate(actor({ total: 44 })).ok).toBe(true);
    expect(infamyBuyGate(actor({ total: 45 })).ok).toBe(false);
  });
  it("предел — по постоянному Бесчестию: стимулятор +10 при постоянных 40 не мешает", () => {
    expect(infamyBuyGate(actor({ total: 50, drugMod: 10 })).ok).toBe(true);
  });
  it("нужно 100 свободного опыта", () => {
    expect(infamyBuyGate(actor({ current: 99 })).ok).toBe(false);
  });
  it("покупка: +1 к базе и счётчику; возврат — обратно; опыт 100 за штуку", () => {
    expect(infamyBuyUpdate(actor({ base: 30, bought: 2 }))).toEqual({
      "system.characteristics.inf.base": 31, "system.experience.infamyBought": 3 });
    expect(infamyRefundUpdate(actor({ base: 31, bought: 3 }))).toEqual({
      "system.characteristics.inf.base": 30, "system.experience.infamyBought": 2 });
    expect(infamyRefundUpdate(actor({ bought: 0 }))).toBeNull();
    expect(infamyXpSpent(actor({ bought: 3 }))).toBe(300);
  });
});
