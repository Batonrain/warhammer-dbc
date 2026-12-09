// test/combat/crown-of-prospero.test.mjs — Корона Просперо (core стр. 251).
import { describe, it, expect } from "vitest";
import { crownOutcome, crownApplies } from "../../module/combat/crown-of-prospero.mjs";

describe("Корона Просперо", () => {
  it("1–81 — игнор, 99 — ещё Феномен, прочее — ничего", () => {
    expect(crownOutcome(1)).toBe("ignore");
    expect(crownOutcome(81)).toBe("ignore");
    expect(crownOutcome(82)).toBe("none");
    expect(crownOutcome(99)).toBe("extra");
    expect(crownOutcome(100)).toBe("none");
  });
  it("только Покровительство Тзинча и надетая Корона", () => {
    const crown = { flags: { "warhammer-dbc": { crownOfProspero: true } } };
    const tz = { system: { alignment: "heretic", patronGod: "tzeentch" }, items: [crown] };
    expect(crownApplies(tz)).toBe(crown);
    expect(crownApplies(tz, () => false)).toBe(null);
    expect(crownApplies({ system: { alignment: "heretic", patronGod: "nurgle" }, items: [crown] })).toBe(null);
  });
});
