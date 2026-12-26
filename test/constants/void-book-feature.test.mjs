// Книга Пустоты — отключаемая подсистема (решение Сергея 24.12): выключатель
// прячет навигатора, пустотные дисциплины и контент книги из выбора.
import { describe, it, expect, afterEach } from "vitest";
import { isContentDisabled, isSubraceDisabled, isDisciplineDisabled, featureSignature, FEATURE_ORDER }
  from "../../module/constants/features.mjs";
import { canHaveFocusDiscipline } from "../../module/constants/disciplines.mjs";

const saved = globalThis.game;
const withVoid = on => {
  globalThis.game = { ...saved, settings: { get: (_s, k) => (k === "voidBook" ? on : true) } };
};
afterEach(() => { globalThis.game = saved; });

const talent = src => ({ type: "talent", system: { bookSource: src } });

describe("выключатель «Книга Пустоты»", () => {
  it("стоит в списке подсистем", () => {
    expect(FEATURE_ORDER).toContain("voidBook");
  });

  it("выключен — прячет корабль, узел, навигатора, дисциплину и талант книги", () => {
    withVoid(false);
    expect(isContentDisabled({ type: "ship" })).toBe(true);
    expect(isContentDisabled({ type: "component" })).toBe(true);
    expect(isContentDisabled(talent("DoomBC — Книга Пустоты, Глава XII: Таланты, «Варп-навигация», стр. 170"))).toBe(true);
    expect(isSubraceDisabled("navigator")).toBe(true);
    expect(isDisciplineDisabled("void")).toBe(true);
    expect(canHaveFocusDiscipline("soulWard")).toBe(false);
  });

  it("выключен — прочий контент не трогает", () => {
    withVoid(false);
    expect(isContentDisabled(talent("Основная книга, стр. 120"))).toBe(false);
    expect(isContentDisabled({ type: "character" })).toBe(false);
    expect(canHaveFocusDiscipline("biomancy")).toBe(true);
  });

  it("включён — ничего не прячет; слепок выключателей различает состояния", () => {
    withVoid(true);
    const on = featureSignature();
    expect(isContentDisabled({ type: "ship" })).toBe(false);
    expect(isSubraceDisabled("navigator")).toBe(false);
    withVoid(false);
    expect(featureSignature()).not.toBe(on);
  });
});
