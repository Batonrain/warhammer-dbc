// test/combat/sacrifice-prep.test.mjs — подготовка жертвы (книга стр. 291, core-5 п.8):
// тест Forbidden Lore (Warp)+0, Успехи ложатся флагом для одного каста с Путём «Жертва».
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { prepareSacrifice, sacrificePrep } from "../../module/combat/sacrifice.mjs";

const actor = rank => {
  const flags = {};
  return { name: "Колдун", items: [], getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
    unsetFlag: async (_s, k) => { delete flags[k]; },
    system: { characteristics: { int: { total: 40, bonus: 4 } }, groupSkills: { forbiddenLore: rank ? [{ specialty: "Warp", rank }] : [] } } };
};
beforeEach(resetCaptured);

describe("prepareSacrifice", () => {
  it("успех: Успехи во флаге, карточка", async () => {
    const a = actor("trained");                 // Порог 40+10 = 50
    captured.dice = [19, 3];                    // 19 → 4 Успеха; 1d5 = 3 минуты
    expect(await prepareSacrifice(a)).toBe(4);
    expect(sacrificePrep(a)).toEqual({ deg: 4 });
    expect(captured.chat.at(-1).content).toContain("жертва готова");
  });
  it("провал: флага нет", async () => {
    const a = actor("knows");
    captured.dice = [90, 2];
    expect(await prepareSacrifice(a)).toBe(0);
    expect(sacrificePrep(a)).toBeNull();
  });
  it("без Навыка — отказ без броска", async () => {
    const a = actor("");
    expect(await prepareSacrifice(a)).toBe(0);
    expect(captured.chat).toHaveLength(0);
  });
});
