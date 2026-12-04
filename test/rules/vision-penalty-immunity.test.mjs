// test/rules/vision-penalty-immunity.test.mjs — иммунитет к штрафам освещения.
import { describe, it, expect } from "vitest";
// Пачка Ж: Второе Зрение — пока поддерживается, штрафов освещения нет.
import { lightPenaltyImmunityReason as lightReason2 } from "../../module/rules/vision-penalty-immunity.mjs";
describe("Второе Зрение", () => {
  const power = sustained => ({ type: "psychicPower", name: "Second Sight / Второе Зрение", system: { isSustained: sustained } });
  it("поддерживается — «Второе Зрение»; не поддерживается — нет", () => {
    expect(lightReason2({ items: [power(true)] })).toBe("Второе Зрение");
    expect(lightReason2({ items: [power(false)] })).toBeNull();
  });
});
