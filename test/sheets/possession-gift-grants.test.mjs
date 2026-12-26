// Дар Одержимого, который выдаёт оружие или Черту (Когти, Рога, Звериные Ноги): переключатель
// обязан пересверить выданное — хук updateItem смену флага giftOff не видит (приёмка #611).
import "../support/foundry-stub.mjs";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../module/apps/mechanics.mjs", async importOriginal => ({
  ...(await importOriginal()),
  syncGrantedAbilities: vi.fn(async () => {}),
  syncGrantedEquipment: vi.fn(async () => {})
}));
const { syncGrantedAbilities, syncGrantedEquipment } = await import("../../module/apps/mechanics.mjs");
const { toggleGift } = await import("../../module/sheets/tabs/possession.mjs");

function possessed(name, off, wounds) {
  const flags = off ? { giftOff: true } : {};
  const item = { id: "g", name: `Gift: ${name} / Дар: ${name}`, type: "talent", system: {}, effects: [], flags: { "warhammer-dbc": flags },
    update: async () => { if (flags.giftOff) delete flags.giftOff; else flags.giftOff = true; }, updateEmbeddedDocuments: async () => {} };
  const items = [item]; items.get = () => item;
  const updates = [];
  return { item, updates, actor: { type: "character", name: "Одержимый", items, flags: {}, getFlag: () => undefined, update: async d => updates.push(d),
    system: { possessed: true, possession: { manifested: true }, corruption: { value: 20 }, conditions: {}, wounds } } };
}

describe("переключатель Дара и выданное им", () => {
  beforeEach(() => { vi.clearAllMocks(); globalThis.game.combat = null; });

  it("включили и выключили — выданные Черты и оружие пересверены оба раза", async () => {
    const { actor, item } = possessed("Когти", true, {});
    await toggleGift(actor, "Когти");
    await toggleGift(actor, "Когти");
    expect(syncGrantedAbilities.mock.calls).toEqual([[item], [item]]);
    expect(syncGrantedEquipment.mock.calls).toEqual([[item], [item]]);
  });

  it("«Гигант» в Проявлении двигает и текущие Раны: +10 при включении, срез до максимума при выключении", async () => {
    const on = possessed("Гигант", true, { value: 8, max: 10, effectiveMax: 10 });
    await toggleGift(on.actor, "Гигант");
    expect(on.updates).toEqual([{ "system.wounds.value": 18 }]);
    const off = possessed("Гигант", false, { value: 18, max: 10, effectiveMax: 20 });
    await toggleGift(off.actor, "Гигант");
    expect(off.updates).toEqual([{ "system.wounds.value": 10 }]);
  });
});
