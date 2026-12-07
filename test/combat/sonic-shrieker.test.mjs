// Аудит 06.12 пачка 2: Звуковой Крикун (core стр. 267) — перезарядка после выстрела 1 ч
// (Poor 4 ч, Good 10 мин, Best 3 Хода), 3 Хода после выстрела нельзя говорить.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { shriekerAdvance, shriekerMuted, shriekerCombatRound, shriekerClock, SHRIEKER_BANK_FLAG } from "../../module/combat/sonic-shrieker.mjs";
import { CONDITION_CLOCK_HANDLERS } from "../../module/combat/condition-clock.mjs";
import { CONDITION_MIRRORS } from "../../module/rules/condition-mirrors.mjs";

const doc = (data) => {
  const flags = {};
  const d = { ...data, getFlag: (s, k) => (k === "installed" ? data.installed : flags[k]),
    update: async p => { for (const [k, v] of Object.entries(p)) {
      if (k.startsWith("flags.")) flags[k.split(".").pop()] = v; else d.system[k.split(".").pop()] = v; } } };
  return d;
};
const actor = (quality, cur = 0) => ({ name: "Еретик", items: [
  doc({ type: "implant", name: "Sonic Shrieker / Звуковой Крикун", installed: true, system: { quality } }),
  doc({ type: "weapon", name: "Sonic Shrieker / Звуковой Крикун (имплант)", system: { magazineCur: cur, magazineMax: 1 } })] });
const weapon = a => a.items[1];

describe("Звуковой Крикун", () => {
  it("Comm.Q: перезарядка через час по Календарю, не раньше", async () => {
    const a = actor("common");
    expect(await shriekerClock(a, { from: 0, to: 3000 })).toBe(false);
    expect(weapon(a).system.magazineCur).toBe(0);
    expect(await shriekerClock(a, { from: 3000, to: 3600 })).toBe(true);
    expect(weapon(a).system.magazineCur).toBe(1);
    expect(weapon(a).getFlag("warhammer-dbc", SHRIEKER_BANK_FLAG)).toBe(0);
  });
  it("Best.Q: 3 Раунда боя — перезаряжен; Немота первые 3 Хода после выстрела", async () => {
    const a = actor("best");
    expect(shriekerMuted(a)).toBe(true);
    const combat = { previous: { round: 1 }, combatants: [{ actor: a }] };
    await shriekerCombatRound(combat, { round: 2 });
    await shriekerCombatRound({ ...combat, previous: { round: 2 } }, { round: 3 });
    expect(weapon(a).system.magazineCur).toBe(0);
    await shriekerCombatRound({ ...combat, previous: { round: 3 } }, { round: 4 });
    expect(weapon(a).system.magazineCur).toBe(1);
    expect(shriekerMuted(a)).toBe(false);
  });
  it("Немота уходит через 3 Хода и при долгой перезарядке; заряжен — говорит", async () => {
    const a = actor("poor");
    await shriekerAdvance(a, 15);
    expect(shriekerMuted(a)).toBe(false);
    expect(weapon(a).system.magazineCur).toBe(0);
    expect(shriekerMuted(actor("common", 1))).toBe(false);
  });
  it("подключено: часы Состояний и Немота-зеркало", () => {
    expect(CONDITION_CLOCK_HANDLERS.some(h => h.run === shriekerClock)).toBe(true);
    expect(CONDITION_MIRRORS.mute.sources.some(s => s.hint?.() === "Звуковой Крикун")).toBe(true);
  });
});
