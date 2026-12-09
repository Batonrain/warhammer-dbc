// test/rules/pact-stage-unique.test.mjs — Стадия Пакта берётся один раз (5-fedc).
import { describe, it, expect } from "vitest";
import { duplicatePactStage } from "../../module/rules/pact-stage-unique.mjs";

const t = name => ({ type: "talent", name });
describe("Стадия Пакта — один раз", () => {
  it("вторая «Стадия Пакта 5 (Когитор)» — блок; другая Стадия или обычный Талант — нет", () => {
    const actor = { items: [t("Cogitor Pact Stage 5 / Стадия Пакта 5 (Когитор)")] };
    expect(duplicatePactStage(actor, t("Cogitor Pact Stage 5 / Стадия Пакта 5 (Когитор)"))).toBe(true);
    expect(duplicatePactStage(actor, t("Cogitor Pact Stage 4 / Стадия Пакта 4 (Когитор)"))).toBe(false);
    expect(duplicatePactStage({ items: [t("Ambidextrous")] }, t("Ambidextrous"))).toBe(false);
  });
});
