// Аудит 06.12 пачка 2: Автосангвина (core стр. 264) — 1 Рана раз в 8 ч (Poor 24, Good 1 ч, Best 10 мин)
// по Календарю, независимо от уровня ранения.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { autosanguineRegenClock, AUTOSANGUINE_BANK_FLAG, sarcophagusRegenClock, SARCOPHAGUS_BANK_FLAG } from "../../module/combat/autosanguine-regen.mjs";
import { CONDITION_CLOCK_HANDLERS } from "../../module/combat/condition-clock.mjs";

beforeEach(() => resetCaptured());
const actorWith = (quality, { installed = true, value = 5, critical = 0 } = {}) => {
  const flags = {};
  const implant = { type: "implant", name: "Autosanguine / Автосангвина", system: { quality },
    getFlag: (s, k) => (k === "installed" ? installed : undefined) };
  const a = { name: "Скитарий", items: [implant], hasPlayerOwner: false,
    system: { wounds: { value, max: 12, critical }, characteristics: { t: { bonus: 4 } } },
    getFlag: (s, k) => flags[k], update: async p => { captured.updates.push(p);
      for (const [k, v] of Object.entries(p)) {
        if (k.startsWith("flags.")) flags[k.split(".").pop()] = v; else a.system.wounds[k.split(".").pop()] = v;
      } } };
  return a;
};

describe("Автосангвина: регенерация по Календарю", () => {
  it("Comm.Q: 8 ч — 1 Рана, остаток копится; тяжело раненый — тот же срок", async () => {
    const a = actorWith("common", { value: 1 });
    expect(await autosanguineRegenClock(a, { from: 0, to: 8 * 3600 + 100 })).toBe(1);
    expect(a.system.wounds.value).toBe(2);
    expect(a.getFlag("warhammer-dbc", AUTOSANGUINE_BANK_FLAG)).toBe(100);
  });
  it("Best.Q: час — 6 Ран; критический урон снимается первым", async () => {
    const a = actorWith("best", { value: 0, critical: 2 });
    expect(await autosanguineRegenClock(a, { from: 0, to: 3600 })).toBe(6);
    expect(a.system.wounds).toMatchObject({ critical: 0, value: 4 });
  });
  it("Poor.Q за 8 ч — ничего; не установлена — ничего; обработчик в часах Состояний", async () => {
    expect(await autosanguineRegenClock(actorWith("poor"), { from: 0, to: 8 * 3600 })).toBe(0);
    expect(await autosanguineRegenClock(actorWith("best", { installed: false }), { from: 0, to: 3600 })).toBe(0);
    expect(CONDITION_CLOCK_HANDLERS.some(h => h.run === autosanguineRegenClock)).toBe(true);
  });
});

// Аудит 25.12, удобство п.2: Саркофаг Дредноута (Книга Машин стр. 57) — 1 Рана каждые 10 минут.
describe("Саркофаг Дредноута: регенерация по Календарю", () => {
  const pilot = interred => { const a = actorWith("common", { value: 3 }); a.items = []; a.system.sarcophagusInterred = interred; return a; };
  it("заключённый: час — 6 Ран, остаток копится; не заключённый — ничего", async () => {
    const a = pilot(true);
    expect(await sarcophagusRegenClock(a, { from: 0, to: 3600 + 300 })).toBe(6);
    expect(a.system.wounds.value).toBe(9);
    expect(a.getFlag("warhammer-dbc", SARCOPHAGUS_BANK_FLAG)).toBe(300);
    expect(await sarcophagusRegenClock(pilot(false), { from: 0, to: 3600 })).toBe(0);
    expect(CONDITION_CLOCK_HANDLERS.some(h => h.run === sarcophagusRegenClock)).toBe(true);
    expect(captured.chat.at(-1)?.content ?? "").toContain("Саркофаг Дредноута");
  });
});
