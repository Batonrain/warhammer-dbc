// Пальцевое оружие: «Перезарядка: тест Tech-Use−10 и ½ смены работы» — аудит 25.12, «досчитать руками».
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { _reloadWeapon, isDigitalRecharge } from "../../module/combat/reload.mjs";
import { weaponFor, actorFor } from "../support/combat-fixtures.mjs";

const SPECIAL = "Умещается в перстень. Перезарядка: тест Tech-Use−10 и ½ смены работы.";
beforeEach(() => { resetCaptured(); globalThis.game.combat = undefined; });

describe("Пальцевое оружие: перезарядка", () => {
  it("распознаётся по тексту «Особого»", () => {
    expect(isDigitalRecharge({ special: SPECIAL })).toBe(true);
    expect(isDigitalRecharge({ special: "Linger: 1d5" })).toBe(false);
  });
  it("вне боя: успех Tech-Use−10 заряжает полностью", async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 4, reload: "–", special: SPECIAL }, { id: "w1" });
    const actor = actorFor({ items: [weapon] });
    actor.system.skills = { techUse: { total: 50 } };
    captured.nextRoll = 20;
    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(4);
    expect(captured.chat.at(-1).content).toContain("Tech-Use");
  });
  it("провал — заряд прежний", async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 1, reload: "–", special: SPECIAL }, { id: "w1" });
    const actor = actorFor({ items: [weapon] });
    actor.system.skills = { techUse: { total: 30 } };
    captured.nextRoll = 90;
    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(0);
  });
});
