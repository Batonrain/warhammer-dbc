// Аудит 25.12, порция 3, п.7: урон и лечение в один миг — лечение не пропадает.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { applyWoundLoss } from "../../module/rules/wounds.mjs";
import { healActor } from "../../module/combat/heal-target.mjs";

function patient() {
  const a = new Actor();
  a.uuid = "Actor.p"; a.id = "p"; a.name = "Пациент"; a.items = [];
  a.system = { wounds: { value: 10, max: 10, effectiveMax: 10, critical: 0 }, characteristics: { t: { bonus: 3 } } };
  a.flags = {}; a.getFlag = () => undefined;
  a.update = async upd => {
    await new Promise(r => setTimeout(r, 20));
    for (const [k, v] of Object.entries(upd)) if (k.startsWith("system.wounds.")) a.system.wounds[k.slice(14)] = v;
    return a;
  };
  return a;
}

describe("лечение в очереди Ран", () => {
  it("10 Ран: урон 6 и лечение 3 разом дают 7", async () => {
    const a = patient();
    await Promise.all([applyWoundLoss(a, 6), healActor(a, 3)]);
    expect(a.system.wounds.value).toBe(7);
  });
});
