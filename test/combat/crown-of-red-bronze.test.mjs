// test/combat/crown-of-red-bronze.test.mjs — Корона Красной Бронзы (стр. 241, 3-core-6b3c).
import "../support/foundry-stub.mjs";
import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

describe("Корона Красной Бронзы", () => {
  it("пак: импульс перегрузки 4d10 м и перезарядка кровью 1", () => {
    const dir = "packs-src/shields/Чародейский/";
    const f = readdirSync(dir).find(n => n.startsWith("Crown_of_Red_Bronze"));
    const j = JSON.parse(readFileSync(dir + f, "utf8"));
    expect(j.flags["warhammer-dbc"]).toMatchObject({ shieldPatron: "khorne", shieldOnlyVsWarp: true, shieldOverloadPsyPulse: "4d10", shieldRepairBloodDamage: 1 });
  });
  it("ремонт перегруженной Короны стоит 1 непоглощаемого урона носителю", async () => {
    const wounds = await import("../../module/rules/wounds.mjs");
    const spy = vi.spyOn(wounds, "applyWoundLoss").mockResolvedValue({});
    const { _repairShield } = await import("../../module/combat/shield.mjs");
    const item = { name: "Корона", system: { status: "overloaded" }, update: async () => {},
      getFlag: (_n, k) => (k === "shieldRepairBloodDamage" ? 1 : undefined) };
    await _repairShield({ name: "Берсерк" }, item);
    expect(spy).toHaveBeenCalledWith(expect.anything(), 1);
  });
});
