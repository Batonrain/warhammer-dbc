// test/combat/reload-ap-cost.test.mjs
//
// Стр. 35, wdbc-x1nz.2.54: «Перезарядка: Действие: Зависит от оружия; Тип:
// Физическое.» system.reload («½»/целое N/«–»/«†»/«N×M»/«¼») раньше нигде не
// читался — перезарядка была полностью бесплатной по ОД. Теперь: «½» → 1 ОД
// (Полудействие), целое N → 2N ОД (N Полных действий за один Ход, не хватило
// бюджета — блокируется целиком). Прочие форматы (почти исключительно у
// оружия техники, либо сноска-«†» без числа) остаются бесплатными — честный
// остаток, не гадаем число за книгу.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { reloadApCost, _reloadWeapon, reloadStep } from "../../module/combat/reload.mjs";
import { weaponFor, actorFor } from "../support/combat-fixtures.mjs";

/** Боеприпас с update() — combat-fixtures.mjs::ammoFor его не даёт, а тут нужен. */
function ammoFor({ quantity = 1, weaponTypes = ["any"] } = {}, { id = "ammo-1", name = "Боеприпас" } = {}) {
  const item = {
    id, name, type: "ammo", system: { properties: [], quantity, weaponTypes },
    getFlag: () => undefined,
    async update(data) { for (const [path, value] of Object.entries(data)) item.system[path.replace(/^system\./, "")] = value; }
  };
  return item;
}

describe("reloadApCost: разбор system.reload", () => {
  it('"½" — 1 ОД (Полудействие)', () => expect(reloadApCost("½")).toBe(1));
  it('"1" — 2 ОД (1 Полное действие)', () => expect(reloadApCost("1")).toBe(2));
  it('"2" — 4 ОД (2 Полных действия)', () => expect(reloadApCost("2")).toBe(4));
  it('"10" — 20 ОД', () => expect(reloadApCost("10")).toBe(20));
  it('"–" (не перезаряжается) — бесплатно', () => expect(reloadApCost("–")).toBe(0));
  it("пустая строка — бесплатно", () => expect(reloadApCost("")).toBe(0));
  it('"†" (сноска без числа, экзотика) — бесплатно', () => expect(reloadApCost("†")).toBe(0));
  it('"4×4" (почти всегда техника) — бесплатно', () => expect(reloadApCost("4×4")).toBe(0));
  it('"¼" — бесплатно', () => expect(reloadApCost("¼")).toBe(0));
  it("undefined/null — бесплатно", () => {
    expect(reloadApCost(undefined)).toBe(0);
    expect(reloadApCost(null)).toBe(0);
  });
});

function combatCharacter(items, { ap = 2 } = {}) {
  const a = actorFor({ items });
  a.type = "character";
  a.system.actionPoints = { value: ap, max: 2 };
  a.update = async data => {
    for (const [path, value] of Object.entries(data)) {
      const keys = path.split(".");
      let node = a;
      for (const k of keys.slice(0, -1)) node = (node[k] ??= {});
      node[keys.at(-1)] = value;
    }
  };
  return a;
}

beforeEach(() => { resetCaptured(); globalThis.game.combat = { started: true }; });
afterEach(() => { resetCaptured(); globalThis.game.combat = undefined; });

describe("_reloadWeapon: расход ОД по system.reload (wdbc-x1nz.2.54)", () => {
  it('reload="1" — тратит 2 ОД (1 Полное действие), перезаряжает магазин', async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 24, reload: "1" }, { id: "w1" });
    const ammo   = ammoFor({ quantity: 3, weaponTypes: ["any"] });
    const actor  = combatCharacter([weapon, ammo], { ap: 2 });

    await _reloadWeapon(actor, weapon);

    expect(weapon.system.magazineCur).toBe(24);
    expect(actor.system.actionPoints.value).toBe(0);
    expect(captured.chat).toHaveLength(1);
  });

  it('reload="½" — тратит только 1 ОД (Полудействие)', async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 6, reload: "½" }, { id: "w1" });
    const ammo   = ammoFor({ quantity: 3, weaponTypes: ["any"] });
    const actor  = combatCharacter([weapon, ammo], { ap: 2 });

    await _reloadWeapon(actor, weapon);

    expect(weapon.system.magazineCur).toBe(6);
    expect(actor.system.actionPoints.value).toBe(1);
  });

  it('"2" (4 ОД) при 2 ОД за Ход — Длительное действие: два Хода по 2 ОД, магазин встаёт на втором (возврат QA 30.11)', async () => {
    const flags = {};
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 24, reload: "2" }, { id: "w1", flags });
    weapon.setFlag = async (sc, k, v) => { flags[`${sc}.${k}`] = v; };
    weapon.unsetFlag = async (sc, k) => { delete flags[`${sc}.${k}`]; };
    const ammo   = ammoFor({ quantity: 3, weaponTypes: ["any"] });
    const actor  = combatCharacter([weapon, ammo], { ap: 2 });

    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(0);
    expect(actor.system.actionPoints.value).toBe(0);
    expect(flags["warhammer-dbc.reloadProgress"]).toMatchObject({ need: 4, paid: 2 });
    expect(captured.chat.at(-1).content).toContain("осталось 2 ОД");
    expect(ammo.system.quantity).toBe(3);

    actor.system.actionPoints.value = 2; // новый Ход
    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(24);
    expect(actor.system.actionPoints.value).toBe(0);
    expect(ammo.system.quantity).toBe(2);
    expect(flags["warhammer-dbc.reloadProgress"]).toBeUndefined();
  });

  it("reloadStep: шаг не больше ОД за Ход, копится до цены", () => {
    expect(reloadStep({ need: 4, paid: 0 }, 2)).toEqual({ pay: 2, paid: 2, done: false, left: 2 });
    expect(reloadStep({ need: 4, paid: 2 }, 2)).toEqual({ pay: 2, paid: 4, done: true, left: 0 });
    expect(reloadStep({ need: 5, paid: 4 }, 2)).toEqual({ pay: 1, paid: 5, done: true, left: 0 });
  });

  it('reload="–" — бесплатно, как раньше', async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 24, reload: "–" }, { id: "w1" });
    const ammo   = ammoFor({ quantity: 3, weaponTypes: ["any"] });
    const actor  = combatCharacter([weapon, ammo], { ap: 2 });

    await _reloadWeapon(actor, weapon);

    expect(weapon.system.magazineCur).toBe(24);
    expect(actor.system.actionPoints.value).toBe(2);
  });

  it("вне боя — бесплатно независимо от reload", async () => {
    globalThis.game.combat = undefined;
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 24, reload: "2" }, { id: "w1" });
    const ammo   = ammoFor({ quantity: 3, weaponTypes: ["any"] });
    const actor  = combatCharacter([weapon, ammo], { ap: 2 });

    await _reloadWeapon(actor, weapon);

    expect(weapon.system.magazineCur).toBe(24);
    expect(actor.system.actionPoints.value).toBe(2);
  });

  it("отмена выбора боеприпаса — ОД не тратятся вовсе", async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 24, reload: "1" }, { id: "w1" });
    const ammoA  = ammoFor({ quantity: 3, weaponTypes: ["any"] }, { id: "ammo-a" });
    const ammoB  = ammoFor({ quantity: 3, weaponTypes: ["any"] }, { id: "ammo-b" });
    const actor  = combatCharacter([weapon, ammoA, ammoB], { ap: 2 });
    globalThis.Dialog = class {
      constructor(opts) { this.opts = opts; }
      render() { this.opts.buttons.cancel.callback(); }
    };

    await _reloadWeapon(actor, weapon);

    expect(actor.system.actionPoints.value).toBe(2);
    expect(weapon.system.magazineCur).toBe(0);
  });
});

// Барабанный Магазин (стр. 200): «Увеличивает … Rld на 1» — +1 Полное действие (2 ОД).
describe("Rld +1 от модификации", () => {
  it("½ → 3 ОД, 1 → 4 ОД", async () => {
    const { reloadApCost: cost } = await import("../../module/combat/reload.mjs");
    expect(cost("½", 1)).toBe(3);
    expect(cost("1", 1)).toBe(4);
    expect(cost("–", 1)).toBe(0);
    expect(cost("½")).toBe(1);
  });
});

// Возврат QA 01.12 (crb-a п.12): Барабанный Магазин (clipMult 2) — лист показывал
// 60, перезарядка заряжала 30. Полный магазин — с модификациями, как на листе.
describe("Барабанный Магазин: перезарядка до ёмкости с модификацией", () => {
  const drum = (weaponId, effects = { clipMult: 2, reloadMod: 0 }) => ({
    id: "drum", name: "Drum Magazine / Барабанный Магазин", type: "weaponMod",
    system: { installedOn: weaponId, effects }, getFlag: () => undefined
  });
  it("clipMult 2 — 30 → 60", async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 30, reload: "½" }, { id: "w1" });
    const actor  = combatCharacter([weapon, ammoFor({ quantity: 2 }), drum("w1")], { ap: 2 });
    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(60);
  });
  it("магазин 30/30 с барабаном не «полон» — дозаряжается до 60", async () => {
    const weapon = weaponFor({ magazineCur: 30, magazineMax: 30, reload: "½" }, { id: "w1" });
    const actor  = combatCharacter([weapon, ammoFor({ quantity: 2 }), drum("w1")], { ap: 2 });
    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(60);
  });
  it("модификация на другом оружии ёмкость не меняет", async () => {
    const weapon = weaponFor({ magazineCur: 0, magazineMax: 30, reload: "½" }, { id: "w1" });
    const actor  = combatCharacter([weapon, ammoFor({ quantity: 2 }), drum("w2")], { ap: 2 });
    await _reloadWeapon(actor, weapon);
    expect(weapon.system.magazineCur).toBe(30);
  });
  it("effectiveClipMax: множитель, прибавка, без модов", async () => {
    const { effectiveClipMax } = await import("../../module/combat/weapon-mods.mjs");
    expect(effectiveClipMax(30, { clipMult: 2, clipMod: 0 })).toBe(60);
    expect(effectiveClipMax(30, { clipMult: 1, clipMod: 5 })).toBe(35);
    expect(effectiveClipMax(30, null)).toBe(30);
  });
});

// Хвост 1fee9d11b: «Дар Омниссии» Скитариев заряжает магазин до ёмкости с модами.
import fsSk from "node:fs";
describe("Дар Омниссии — ёмкость с модами", () => {
  it("combat/skitarii-modules.mjs берёт effectiveClipMax, не сырой magazineMax", () => {
    const src = fsSk.readFileSync("module/combat/skitarii-modules.mjs", "utf8");
    expect(src).toMatch(/effectiveClipMax\(w\.system\.magazineMax, getModEffects\(actor, w\)\)/);
    expect(src).not.toMatch(/"system\.magazineCur": Number\(w\.system\.magazineMax\)/);
  });
});
