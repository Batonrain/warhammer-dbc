// test/rules/shielded-hit.test.mjs — щит погасил попадание: эффекты свойств карточки не применяются (3-core-399d).
import { describe, it, expect } from "vitest";
import { shieldedBreachRecord, allHitsShielded } from "../../module/rules/shielded-hit.mjs";

describe("Погашенное щитом попадание", () => {
  it("единственное попадание погашено — эффекты не идут", () => {
    const rec = shieldedBreachRecord(null, "m1");
    expect(allHitsShielded(rec, "m1")).toBe(true);
  });
  it("одно погашено, другое этой же очереди прошло — эффекты идут", () => {
    const rec = { ...shieldedBreachRecord(null, "m1"), landed: true, breached: true };
    expect(allHitsShielded(rec, "m1")).toBe(false);
    expect(shieldedBreachRecord(rec, "m1")).toMatchObject({ landed: true, breached: true, shielded: true });
  });
  it("запись другой карточки — не мешает", () => {
    expect(allHitsShielded(shieldedBreachRecord(null, "m1"), "m2")).toBe(false);
    expect(shieldedBreachRecord({ messageId: "m0", breached: true, landed: true }, "m1")).toMatchObject({ breached: false, landed: false });
  });
});
