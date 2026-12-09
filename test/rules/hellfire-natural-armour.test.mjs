// test/rules/hellfire-natural-armour.test.mjs — Адский Огонь (болт стр. 205,
// Экзитус стр. 188): «Против биологических существ игнорирует Трейт Natural Armour».
import { describe, it, expect } from "vitest";
import { naturalArmourIgnoredAt } from "../../module/rules/natural-machine-armour.mjs";

const trait = (name, ap) => ({ type: "trait", name, system: { rating: ap },
  effects: [{ changes: ["head", "body"].map(k => ({ key: `system.armorBonus.${k}`, type: "add", value: ap })) }] });

describe("Адский Огонь снимает Естественную Броню у биологических", () => {
  it("Natural Armour (4) — снять 4 с торса", () => {
    expect(naturalArmourIgnoredAt({ type: "character", items: [trait("Natural Armour / Естественная Броня (4)", 4)] }, "body")).toBe(4);
  });
  it("локация без брони Черты — 0", () => {
    expect(naturalArmourIgnoredAt({ type: "character", items: [trait("Natural Armour (4)", 4)] }, "leftLeg")).toBe(0);
  });
  it("с Чертой Machine — не биологическое, 0", () => {
    expect(naturalArmourIgnoredAt({ type: "character", items: [trait("Natural Armour (4)", 4), trait("Machine (2)", 2)] }, "body")).toBe(0);
  });
  it("техника — 0", () => {
    expect(naturalArmourIgnoredAt({ type: "vehicle", items: [trait("Natural Armour (4)", 4)] }, "body")).toBe(0);
  });
});

// Через урон: болт Адский Огонь в оружии стрелка снимает AP Natural Armour с торса.
import { beforeEach, afterEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { applyDamageToActor } from "../../module/combat/damage.mjs";

function target(ap) {
  const items = Object.assign([trait("Natural Armour / Естественная Броня (4)", 4)], { contents: [] });
  const actor = {
    id: "t1", name: "Зверь", type: "character",
    system: { absorption: { body: ap, toughnessBonus: 0, propFlags: {} }, wounds: { value: 30, critical: 0, max: 30 } },
    items, getFlag: () => undefined, async unsetFlag() {}, async setFlag() {},
    async update(d) { if (d["system.wounds.value"] !== undefined) actor.system.wounds.value = d["system.wounds.value"]; }
  };
  return actor;
}
describe("Адский Огонь в уроне", () => {
  const ammo = (on) => ({ name: "Hellfire / Адский огонь", system: { ignoreNaturalArmourBio: on } });
  const gun = (on) => ({ system: { loadedAmmoId: "a1" }, actor: { items: { get: () => ammo(on) } } });
  let on = true;
  beforeEach(() => { resetCaptured(); globalThis.fromUuid = async u => u === "Item.gun" ? gun(on) : null; });
  afterEach(() => { globalThis.fromUuid = async () => null; });
  const dmg = { rawDamage: 10, penetration: 0, damageType: "chemical", hitLocation: "Торс", weaponUuid: "Item.gun", attackerName: "С", weaponName: "Болтер" };
  it("AP 4 от Natural Armour не поглощает: 10 урона проходят целиком", async () => {
    on = true; const a = target(4);
    await applyDamageToActor(a, dmg);
    expect(a.system.wounds.value).toBe(20);
  });
  it("обычный болт — броня поглощает 4", async () => {
    on = false; const a = target(4);
    await applyDamageToActor(a, dmg);
    expect(a.system.wounds.value).toBe(24);
  });
});
