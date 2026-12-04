// test/rules/runic-weave-visibility.test.mjs — «Вязь на виду» (core стр. 433, макет UI 01.12).
import { describe, it, expect } from "vitest";
import { weaveNeedsVisibility, hiddenFromMindSight, blurredInDivination } from "../../module/rules/runic-weave-visibility.mjs";

const weave = (name, exposed = false) => ({ type: "runicWeave", name, system: { exposed } });

describe("вязи, работающие скрытыми", () => {
  it("галочка нужна только Водной Глади и Разбитому Зеркалу", () => {
    expect(weaveNeedsVisibility(weave("Водная Гладь"))).toBe(true);
    expect(weaveNeedsVisibility(weave("Разбитое Зеркало"))).toBe(true);
    expect(weaveNeedsVisibility(weave("Белый Шум"))).toBe(false);
    expect(weaveNeedsVisibility({ type: "gear", name: "Водная Гладь" })).toBe(false);
  });
  it("скрытая защищает, на виду — нет", () => {
    expect(hiddenFromMindSight({ items: [weave("Водная Гладь")] })).toBe(true);
    expect(hiddenFromMindSight({ items: [weave("Водная Гладь", true)] })).toBe(false);
    expect(blurredInDivination({ items: [weave("Разбитое Зеркало")] })).toBe(true);
    expect(blurredInDivination({ items: [weave("Разбитое Зеркало", true)] })).toBe(false);
    expect(hiddenFromMindSight({ items: [] })).toBe(false);
    // не нанесена / носитель снят — вязь не действует, никого не прячет (ревью 01.12)
    expect(hiddenFromMindSight({ items: [weave("Водная Гладь")] }, () => false)).toBe(false);
  });
});
