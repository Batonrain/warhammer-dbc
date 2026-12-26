// test/apps/ap-token-badge.test.mjs — метка «0 ОД» на фишке (М8А, QA 26.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { apBadgeVisible } from "../../module/apps/ap-token-badge.mjs";

const actor = (value, max = 2, type = "character") => ({ type, system: { actionPoints: { value, max } } });
const on = { inCombat: true, encounter: true, apOn: true };

describe("метка 0 ОД", () => {
  it("в начатом бою у участника 0 ОД — есть", () => expect(apBadgeVisible(actor(0), on)).toBe(true));
  it("ОД остались, бой не начат, не участник, ОД выключены, нет ОД вовсе — нет", () => {
    expect(apBadgeVisible(actor(1), on)).toBe(false);
    expect(apBadgeVisible(actor(0), { ...on, encounter: false })).toBe(false);
    expect(apBadgeVisible(actor(0), { ...on, inCombat: false })).toBe(false);
    expect(apBadgeVisible(actor(0), { ...on, apOn: false })).toBe(false);
    expect(apBadgeVisible(actor(0, 0), on)).toBe(false);
    expect(apBadgeVisible(actor(0, 2, "vehicle"), on)).toBe(false);
  });
});
