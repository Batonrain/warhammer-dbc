// test/combat/weapon-mod-hit-parts.test.mjs
// Чек окна атаки называет каждую модификацию оружия отдельной строкой, поэтому
// getModEffects отдаёт, кто сколько внёс, и сумма обязана сойтись с итогом.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const weapon = (system = {}) => ({ id: "w1", type: "weapon", system: { weaponProps: [], ...system } });
const mod = (id, name, effects, system = {}) =>
  ({ id, name, type: "weaponMod", system: { installedOn: "w1", effects, ...system } });
const actorWith = (...items) => {
  items.get = id => items.find(i => i.id === id) ?? null;
  return { id: "hero", items };
};
const sum = parts => parts.reduce((n, p) => n + p.value, 0);

function checkSums(fx, where = "") {
  expect(sum(fx.hitParts.any), where).toBe(fx.attackMod);
  expect(sum(fx.hitParts.single), where).toBe(fx.rofSingleAttackMod);
  expect(sum(fx.hitParts.semi), where).toBe(fx.rofSemiAttackMod);
  expect(sum(fx.hitParts.full), where).toBe(fx.rofFullAttackMod);
}

describe("getModEffects: кто сколько внёс в попадание", () => {
  it("без модификаций список пуст", () => {
    const fx = getModEffects(actorWith(), weapon());
    expect(fx.hitParts).toEqual({ any: [], single: [], semi: [], full: [] });
  });

  it("каждая модификация названа русской половиной имени", () => {
    const fx = getModEffects(actorWith(
      mod("m1", "Weighted / Утяжелённое", { attackMod: -10 }),
      mod("m2", "Personal Grip / Персональный Хват", { fittedToId: "hero", fittedBonus: 5 }),
      mod("m3", "Laser Sight / Лазерный Прицел", { rofSingleAttackMod: 10 }, { modGroup: "sights" })
    ), weapon());
    expect(fx.hitParts.any).toEqual([{ name: "Утяжелённое", value: -10 }, { name: "Персональный Хват", value: 5 }]);
    expect(fx.hitParts.single).toEqual([{ name: "Лазерный Прицел", value: 10 }]);
    checkSums(fx);
  });

  it("чужая подстройка — штраф с тем же именем", () => {
    const fx = getModEffects(actorWith(mod("m1", "Персональный Хват", { fittedToId: "thief", fittedBonus: 5 })), weapon());
    expect(fx.hitParts.any).toEqual([{ name: "Персональный Хват", value: -5 }]);
    checkSums(fx);
  });

  it("Корвидари: удвоение лазерного прицела подписано боеприпасом", () => {
    const ammo = { id: "a1", name: "Korvidari / Корвидари", type: "ammunition", system: {}, flags: { "warhammer-dbc": { korvidari: true } } };
    const fx = getModEffects(actorWith(ammo,
      mod("m3", "Laser Sight / Лазерный Прицел", { rofSingleAttackMod: 10 }, { modGroup: "sights" })
    ), weapon({ loadedAmmoId: "a1" }));
    expect(fx.hitParts.single).toEqual([{ name: "Лазерный Прицел", value: 10 }, { name: "Корвидари", value: 10 }]);
    expect(fx.hitParts.semi).toEqual([{ name: "Корвидари", value: 20 }]);
    checkSums(fx);
  });

  it("у каждой модификации пака сумма сходится с итогом", () => {
    for (const { doc } of allPackDocuments("weapon-mods")) {
      const m = mod("m1", doc.name, { ...doc.system.effects, fittedToId: doc.system.effects?.fittedBonus ? "hero" : "" }, { modGroup: doc.system.modGroup });
      checkSums(getModEffects(actorWith(m), weapon()), doc.name);
    }
  });
});
