// Находка Аудита 25.12: ключ «system.speed» никто не читал — «+1 к скорости» у
// самодельных сапог молча не работал. Рабочий вход — system.movement.spdBonus, фаза «Начальная».
import { describe, it, expect } from "vitest";
import { EFFECT_KEY_LABELS, expectedPhase } from "../../module/constants/effect-keys.mjs";
import { repairEffectPhases } from "../../module/migrations/item-effects.mjs";

describe("ключ скорости в эффектах", () => {
  it("в списке только рабочий ключ, и он применяется до расчёта листа", () => {
    expect(EFFECT_KEY_LABELS["system.speed"]).toBeUndefined();
    expect(EFFECT_KEY_LABELS["system.movement.spdBonus"]).toBeTruthy();
    expect(expectedPhase("system.movement.spdBonus")).toBe("initial");
  });
  it("починка переводит старый ключ на рабочий", async () => {
    let saved = null;
    const effect = { system: { changes: [{ key: "system.speed", type: "add", value: "1", phase: "final" }] },
      update: async u => { saved = u["system.changes"]; } };
    expect(await repairEffectPhases({ effects: [effect] })).toBe(1);
    expect(saved[0]).toMatchObject({ key: "system.movement.spdBonus", phase: "initial" });
  });
});
