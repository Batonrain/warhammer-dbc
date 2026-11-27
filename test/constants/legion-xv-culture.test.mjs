import { describe, it, expect } from "vitest";
import { resolveCultureFx } from "../../module/constants/legions.mjs";

// Книга 09-06, XV Тысяча Сынов, культура «Хранители Знаний»: Common Lore
// (Chaos и Imperium)+10 и Scholastic Lore (Legend, Numerology и Occult)+10.
describe("культура XV легиона выдаёт Навыки по книге", () => {
  it("пять Навыков Lore +10", () => {
    const fx = resolveCultureFx("XV", null);
    expect(fx.grantSkills).toEqual(expect.arrayContaining([
      "Common Lore (Chaos)+10", "Common Lore (Imperium)+10",
      "Scholastic Lore (Legend)+10", "Scholastic Lore (Numerology)+10", "Scholastic Lore (Occult)+10"
    ]));
  });
});
