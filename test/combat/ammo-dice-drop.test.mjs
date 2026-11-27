// test/combat/ammo-dice-drop.test.mjs
//
// Сверка core, пачка 2: спецбоеприпасы «убирает 1 кубик урона» (Диаволо, Фраг
// автопушки, стр. 204) — отрицательные «Кубы урона» снимают кубик базы.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, ammoFor, setTargets } from "../support/combat-fixtures.mjs";
import { _executeAttackRoll } from "../../module/combat/attack.mjs";

const card = () => captured.chat.at(-1)?.content ?? "";
beforeEach(() => { resetCaptured(); setTargets([]); globalThis.game.actors = []; });
afterEach(() => { delete globalThis.game.actors; });

describe("Боеприпас с −1 кубиком урона", () => {
  it("3d10+8 → 2d10+8: кубы 7 и 3 дают 18", async () => {
    const ammo = ammoFor({ damageDiceMod: -1, weaponTypes: ["solid"] }, { id: "am1" });
    const weapon = weaponFor({ damage: "3d10+8", loadedAmmoId: "am1" });
    const actor = actorFor({ items: [weapon, ammo] });
    captured.dice = [20, 7, 3, 9, 9, 9];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(card()).toContain('data-damage="18"');
  });
});
