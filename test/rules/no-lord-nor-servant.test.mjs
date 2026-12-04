// test/rules/no-lord-nor-servant.test.mjs — Моритат: только Командное Присутствие (596-r6).
import { describe, it, expect } from "vitest";
import { noLordCommandBlock } from "../../module/rules/no-lord-nor-servant.mjs";

const moritat = { name: "Моритат", items: [{ type: "trait", name: "No Lord, Nor Servant / Ни Владыка, Ни Слуга" }] };
describe("Ни Владыка, Ни Слуга", () => {
  it("Короткие, Детальные и Брифинг — отказ; Присутствие — можно", () => {
    expect(noLordCommandBlock(moritat, "short")).toContain("Короткие");
    expect(noLordCommandBlock(moritat, "detail")).toContain("Детальные");
    expect(noLordCommandBlock(moritat, "briefing")).toContain("Брифинг");
    expect(noLordCommandBlock(moritat, "presence")).toBe("");
  });
  it("без Черты — без ограничений", () => {
    expect(noLordCommandBlock({ name: "Капитан", items: [] }, "short")).toBe("");
  });
});
