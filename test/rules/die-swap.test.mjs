// test/rules/die-swap.test.mjs — замена кубика урона Успехами (стр. 34).
import { describe, it, expect } from "vitest";
import { swappedDamage } from "../../module/rules/die-swap.mjs";
describe("Кубик→Успехи при масштабе урона (возврат QA: Лезвия Душ)", () => {
  it("без масштаба — текущий − кубик + Успехи", () => {
    expect(swappedDamage({ current: 15, die: 2, successes: 5 })).toBe(18);
  });
  it("Лезвия Душ: сумма до масштаба 15 (итог 8), кубик 2→5 — (15+3)/2 = 9", () => {
    expect(swappedDamage({ current: 8, pre: 15, die: 2, successes: 5, halve: true })).toBe(9);
  });
  it("Беспомощная ×2: 10 (итог 20), кубик 1→4 — 26", () => {
    expect(swappedDamage({ current: 20, pre: 10, die: 1, successes: 4, double: true })).toBe(26);
  });
});
