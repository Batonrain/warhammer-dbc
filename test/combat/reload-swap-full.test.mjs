// test/combat/reload-swap-full.test.mjs
//
// QA L7 12.12: у плазмы с Фторированным «первое заряжание иногда не закрепляется».
// Причина: оружие из пака всегда с полным магазином, а «Перезарядить» на полном
// магазине молча отказывало («магазин уже полон») — loadedAmmoId не менялся.
// Теперь полный магазин можно перезарядить СМЕНОЙ боеприпаса: окно выбора
// (отмена ничего не стоит), тот же расход ОД и магазина, что у обычной перезарядки.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured, fakeHtml } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { _reloadWeapon, swapAmmoCandidates } from "../../module/combat/reload.mjs";
import { weaponFor, actorFor } from "../support/combat-fixtures.mjs";

function ammoFor({ quantity = 1 } = {}, { id = "ammo-1", name = "Боеприпас" } = {}) {
  const item = {
    id, name, type: "ammo", system: { properties: [], quantity, weaponTypes: ["plasma"] },
    getFlag: () => undefined,
    async update(data) { for (const [path, value] of Object.entries(data)) item.system[path.replace(/^system\./, "")] = value; }
  };
  return item;
}

beforeEach(() => { resetCaptured(); captured.dialog = null; globalThis.game.combat = undefined; });
afterEach(() => { resetCaptured(); });

describe("swapAmmoCandidates", () => {
  const a = { id: "a", system: { quantity: 2 } }, b = { id: "b", system: { quantity: 0 } }, c = { id: "c", system: { quantity: 1 } };
  it("кроме заряженного и пустых", () => expect(swapAmmoCandidates([a, b, c], "a")).toEqual([c]));
  it("ничего не заряжено — все с запасом", () => expect(swapAmmoCandidates([a, b, c], "")).toEqual([a, c]));
});

describe("_reloadWeapon: полный магазин", () => {
  it("Фторированное в полную плазму: окно выбора → заряжено, магазин потрачен", async () => {
    const weapon = weaponFor({ weaponType: "plasma", magazineCur: 12, magazineMax: 12, reload: "–" }, { id: "w1" });
    const fluor  = ammoFor({ quantity: 1 }, { id: "fluor", name: "Fluorinated / Фторированное" });
    const actor  = actorFor({ items: [weapon, fluor] });

    const done = _reloadWeapon(actor, weapon);
    await new Promise(r => setTimeout(r, 0));
    expect(captured.dialog).toBeTruthy();
    captured.dialog.buttons.reload.callback(fakeHtml({ "#ammo-choice": "fluor" }));
    await done;

    expect(weapon.system.loadedAmmoId).toBe("fluor");
    expect(weapon.system.magazineCur).toBe(12);
    expect(fluor.system.quantity).toBe(0);
  });

  it("смена заряженного боеприпаса: вынутый полный магазин возвращается в запас", async () => {
    const weapon = weaponFor({ weaponType: "plasma", magazineCur: 12, magazineMax: 12, reload: "–", loadedAmmoId: "std" }, { id: "w1" });
    const std    = ammoFor({ quantity: 2 }, { id: "std", name: "Стандартный" });
    const fluor  = ammoFor({ quantity: 1 }, { id: "fluor", name: "Fluorinated / Фторированное" });
    const actor  = actorFor({ items: [weapon, std, fluor] });

    const done = _reloadWeapon(actor, weapon);
    await new Promise(r => setTimeout(r, 0));
    captured.dialog.buttons.reload.callback(fakeHtml({ "#ammo-choice": "fluor" }));
    await done;

    expect(weapon.system.loadedAmmoId).toBe("fluor");
    expect(fluor.system.quantity).toBe(0);
    expect(std.system.quantity).toBe(3);
  });

  it("без магазина (Обойма ∞, ёмкость 0) — смены нет, запас не тронут", async () => {
    const weapon = weaponFor({ weaponType: "plasma", magazineCur: 0, magazineMax: 0 }, { id: "w1" });
    const fluor  = ammoFor({ quantity: 2 }, { id: "fluor" });
    const actor  = actorFor({ items: [weapon, fluor] });

    await _reloadWeapon(actor, weapon);

    expect(captured.dialog).toBeNull();
    expect(fluor.system.quantity).toBe(2);
  });

  it("сменить не на что (тот же боеприпас уже заряжен) — отказ без окна", async () => {
    const weapon = weaponFor({ weaponType: "plasma", magazineCur: 12, magazineMax: 12, loadedAmmoId: "fluor" }, { id: "w1" });
    const fluor  = ammoFor({ quantity: 3 }, { id: "fluor" });
    const actor  = actorFor({ items: [weapon, fluor] });

    await _reloadWeapon(actor, weapon);

    expect(captured.dialog).toBeNull();
    expect(fluor.system.quantity).toBe(3);
  });
});
