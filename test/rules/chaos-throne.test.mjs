// Трон Хаоса (core стр. 260) — rules/chaos-throne.mjs.
import { describe, it, expect } from "vitest";
import {
  throneShieldMax, throneShieldNow, activeThrone, throneRefusal, throneAbsorb, throneFeed, throneFeedRadius, isMobileThrone
} from "../../module/rules/chaos-throne.mjs";

const NS = "warhammer-dbc";
const throne = ({ quality = "common", availability = 3, shield = null, active = true } = {}) => ({
  system: { quality, availability, active }, flags: { [NS]: { chaosThrone: true, ...(shield != null ? { chaosThroneShield: shield } : {}) } }
});
const champ = (inf, items = [], cor = 0) => ({ items, system: { characteristics: { inf: { total: inf } }, corruption: { value: cor } } });

describe("Трон Хаоса: щит", () => {
  it("по Качеству 20/40/60/80, мобильный (R4+) вдвое", () => {
    expect(["poor", "common", "good", "best"].map(q => throneShieldMax(throne({ quality: q })))).toEqual([20, 40, 60, 80]);
    expect(isMobileThrone(throne({ availability: 4 }))).toBe(true);
    expect(throneShieldMax(throne({ availability: 4 }))).toBe(20);
  });
  it("нет флага — полный; флаг — как есть", () => {
    expect(throneShieldNow(throne())).toBe(40);
    expect(throneShieldNow(throne({ shield: 7 }))).toBe(7);
  });
  it("урон: чемпион ничего не теряет, лишнее сверх щита теряется, 0 — отключение", () => {
    expect(throneAbsorb(40, 12)).toEqual({ net: 0, shieldAfter: 28, absorbed: 12, lost: 0, depleted: false });
    expect(throneAbsorb(5, 12)).toEqual({ net: 0, shieldAfter: 0, absorbed: 5, lost: 7, depleted: true });
  });
  it("подпитка: +W.b, не выше предела", () => {
    expect(throneFeed(throne({ shield: 30 }), 4)).toBe(34);
    expect(throneFeed(throne({ shield: 38 }), 4)).toBe(40);
  });
});

describe("Трон Хаоса: доступ", () => {
  it("действует включённый трон с непустым щитом", () => {
    expect(activeThrone(champ(60, [throne()]))).not.toBeNull();
    expect(activeThrone(champ(60, [throne({ active: false })]))).toBeNull();
    expect(activeThrone(champ(60, [throne({ shield: 0 })]))).toBeNull();
  });
  it("Inf 60+ и непустой щит", () => {
    expect(throneRefusal(champ(59), throne())).toMatch(/Inf 60\+/);
    expect(throneRefusal(champ(60), throne({ shield: 0 }))).toMatch(/пуст/);
    expect(throneRefusal(champ(75), throne())).toBe("");
  });
  it("радиус подпитки — Cor.b", () => {
    expect(throneFeedRadius(champ(60, [], 47))).toBe(4);
    expect(throneFeedRadius({ system: { corruptionBonus: 6 } })).toBe(6);
  });
});
