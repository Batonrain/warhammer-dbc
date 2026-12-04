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

// Капсула (стр. 204): «меняет кубик урона на 1d5 … −2 Dmg» — грань кубика
// базы меняется полем «Кубик взамен» (damageDieOverride), число кубиков то же.
describe("Боеприпас с заменой кубика урона (Капсула)", () => {
  it("1d10+4 с Капсулой (кубик 5, −2) → 1d5+2: куб 3 даёт 5", async () => {
    const ammo = ammoFor({ damageDieOverride: 5, damageMod: -2, weaponTypes: ["solid"] }, { id: "am2" });
    const weapon = weaponFor({ damage: "1d10+4", loadedAmmoId: "am2" });
    const actor = actorFor({ items: [weapon, ammo] });
    captured.dice = [20, 3, 9, 9, 9];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(card()).toContain('data-damage="5"');
    expect(card()).toMatch(/1d5/);
  });
  it("без поля — кубик не трогается", async () => {
    const ammo = ammoFor({ damageMod: -2, weaponTypes: ["solid"] }, { id: "am3" });
    const weapon = weaponFor({ damage: "1d10+4", loadedAmmoId: "am3" });
    const actor = actorFor({ items: [weapon, ammo] });
    captured.dice = [20, 7, 9, 9, 9];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(card()).toContain('data-damage="9"');
  });
});

// ЭМИ (стр. 168): мощность поля бросается один раз при атаке и едет в кнопку урона.
describe("ЭМИ: одна мощность поля на атаку", () => {
  it("кнопка урона несёт data-haywire-power", async () => {
    const weapon = weaponFor({ damage: "1d10", weaponProps: [{ key: "haywire", rating: 3 }] });
    const actor = actorFor({ items: [weapon] });
    captured.dice = [20, 5, 7, 7, 7];
    await _executeAttackRoll(actor, weapon, "bs", 45, "single", null, {});
    expect(card()).toMatch(/data-haywire-power="\d+"/);
  });
});
