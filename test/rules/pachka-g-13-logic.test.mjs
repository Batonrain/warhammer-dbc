// test/rules/pachka-g-13-logic.test.mjs — логика пачки Г п.13 (макет одобрен Сергеем 30.11).
import { describe, it, expect } from "vitest";
import { shieldBypassEvadeBonus } from "../../module/rules/attack-shield-ui.mjs";
import { armorNulledBy, isHeadHit } from "../../module/combat/armor-properties.mjs";
import { handShieldCovers, runicGauntletGrips } from "../../module/rules/shield-gates.mjs";

describe("Обход щита цели", () => {
  it("купол или Выпад сквозь Сквозной — цели +20 к Избеганию", () => {
    expect(shieldBypassEvadeBonus("dome")).toBe(20);
    expect(shieldBypassEvadeBonus("penetrating")).toBe(20);
    expect(shieldBypassEvadeBonus("")).toBe(0);
  });
});

describe("Лицо при открытом шлеме", () => {
  it("AP шлема Open в лицо не действует, лицо — голова", () => {
    expect(armorNulledBy({ noEyeCalled: true }, { hitLocation: "Лицо (Голова)" })).toBe(true);
    expect(armorNulledBy({ noEyeCalled: false }, { hitLocation: "Лицо (Голова)" })).toBe(false);
    expect(isHeadHit("Лицо (Голова)")).toBe(true);
  });
});

describe("Руническая Перчатка", () => {
  const glove = hand => ({ type: "forcefield", system: { equipped: true }, flags: { "warhammer-dbc": { shieldHand: hand } } });
  it("на неосновной руке прикрывает только её", () => {
    const actor = { system: { mainHand: "right" } };
    expect(handShieldCovers(glove("off"), actor, "Л. Рука")).toBe(true);
    expect(handShieldCovers(glove("off"), actor, "П. Рука")).toBe(false);
    expect(handShieldCovers(glove("main"), actor, "П. Рука")).toBe(true);
  });
  it("Cor 40+ и перчатка на неосновной — силовой меч в Ближний Хват; обе — и Мордхау", () => {
    const sword = { system: { meleeCategory: "Меч", weaponType: "power" } };
    const a = (cor, hands) => ({ system: { corruption: { value: cor } }, items: hands.map(glove) });
    expect(runicGauntletGrips(a(40, ["off"]), sword)).toEqual(["Бл"]);
    expect(runicGauntletGrips(a(40, ["off", "main"]), sword)).toEqual(["Бл", "Мх"]);
    expect(runicGauntletGrips(a(39, ["off"]), sword)).toEqual([]);
    expect(runicGauntletGrips(a(60, ["main"]), sword)).toEqual([]);
    expect(runicGauntletGrips(a(60, ["off"]), { system: { meleeCategory: "Топор", weaponType: "power" } })).toEqual([]);
  });
});
