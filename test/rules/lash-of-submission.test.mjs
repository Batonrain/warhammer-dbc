// test/rules/lash-of-submission.test.mjs — Плеть Подчинения (пачка Ж, стр. 341).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { psyLashHands } from "../../module/rules/hands.mjs";
import { lashPowersToDrop } from "../../module/combat/psychic-sustain.mjs";

const lash = (timed = true) => ({ type: "psychicPower", name: "Lash of Submission / Плеть Подчинения",
  flags: { "warhammer-dbc": timed ? { psyTimed: { unit: "worldTime", expiresAt: 99 } } : {} } });

describe("Плеть Подчинения", () => {
  it("держит жертву — занимает руку; без срока — нет", () => {
    expect(psyLashHands({ items: [lash()] })).toBe(1);
    expect(psyLashHands({ items: [lash(false)] })).toBe(0);
    expect(psyLashHands({ items: [{ ...lash(), name: "Smite" }] })).toBe(0);
  });
  it("к снятию при Оглушении/потере сознания — только Плеть со сроком", () => {
    expect(lashPowersToDrop({ items: [lash(), lash(false), { ...lash(), name: "Smite" }] })).toHaveLength(1);
  });
});
