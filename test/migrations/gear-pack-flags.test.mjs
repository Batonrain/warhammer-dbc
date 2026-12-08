// test/migrations/gear-pack-flags.test.mjs — флаги автоматики снаряжения уже выданным копиям (ревью тред #24, находка 6).
import { describe, it, expect } from "vitest";
import { gearPackFlagPatch, GEAR_FLAG_KEYS, staleTwinOf } from "../../module/migrations/gear-pack-flags.mjs";
import { waiveNewOneShots } from "../../module/apps/content-sync.mjs";
import { spendExpendable } from "../../module/combat/spend-expendable.mjs";

const NS = "warhammer-dbc";
describe("gearPackFlagPatch", () => {
  const pack = { type: "gear", flags: { [NS]: { thornHeart: true, falconHand: "right", mechanics: [] } } };
  it("дописывает недостающие флаги из пака, Механику не трогает", () => {
    expect(gearPackFlagPatch({ type: "gear", flags: {} }, pack)).toEqual({ [`flags.${NS}.thornHeart`]: true, [`flags.${NS}.falconHand`]: "right" });
  });
  it("идемпотентна: уже проставленное (и правленое руками) не трогает", () => {
    expect(gearPackFlagPatch({ type: "gear", flags: { [NS]: { thornHeart: true, falconHand: "left" } } }, pack)).toBe(null);
  });
  it("другой тип или нет образца — ничего", () => {
    expect(gearPackFlagPatch({ type: "talent", flags: {} }, pack)).toBe(null);
    expect(gearPackFlagPatch({ type: "gear", flags: {} }, null)).toBe(null);
    expect(gearPackFlagPatch({ type: "tool", flags: {} }, pack)).toBe(null);
  });
  it("список меток покрывает новые флаги паков", () => {
    for (const k of ["cruelSun", "cilice", "nullRod", "targetCorruptionDmg", "requiresRage", "tortureTools",
      "extinguisher", "extinguisherCharge", "crystalSpire", "tizcanAnchor", "deprivationChamber"]) expect(GEAR_FLAG_KEYS).toContain(k);
  });
  it("Сердце/Жилет/Клыки: парное оружие снимается (возврат QA #24), остальное не трогается", () => {
    const own = [{ type: "weapon", flags: { [NS]: { integralAttack: true, grantedByItem: "g1" } } }];
    expect(staleTwinOf({ id: "g1", system: { linkedWeapon: "X" }, flags: { [NS]: { bloodskullHeart: true, twinId: "abc" } } }, own)).toBe("abc");
    expect(staleTwinOf({ id: "g1", system: { linkedWeapon: "X" }, flags: { [NS]: { silverFangs: true } } }, own)).toBe("");
    expect(staleTwinOf({ id: "g1", system: { linkedWeapon: "" }, flags: { [NS]: { demolitionVest: true } } }, own)).toBe(null);
    expect(staleTwinOf({ id: "g1", system: { linkedWeapon: "X" }, flags: { [NS]: { twinId: "abc" } } }, own)).toBe(null);
  });
  it("имплант со встроенной атакой (Когти-Лезвия, возврат QA 07.12): парное оружие снимается и без метки", () => {
    const own = [{ type: "weapon", flags: { [NS]: { integralAttack: true, grantedByItem: "i1" } } }];
    expect(staleTwinOf({ id: "i1", type: "implant", system: { linkedWeapon: "X" }, flags: { [NS]: { twinId: "abc" } } }, own)).toBe("abc");
    expect(staleTwinOf({ id: "i1", type: "implant", system: { linkedWeapon: "X" }, flags: { [NS]: { twinId: "abc" } } }, [])).toBe(null);
  });
  it("в паке у имплантов со встроенной атакой нет парного оружия", async () => {
    const { packDocByFileHint } = await import("../support/pack-doc.mjs");
    for (const f of ["packs-src/implants/Кибернетика/Blade_Tines___Когти_Лезвия_nFV6Or2LPv9glXlT.json",
      "packs-src/implants/Кибернетика/Sonic_Shrieker___Звуковой_Крикун_t9ncnfJySLwSCftJ.json"]) expect(packDocByFileHint(f).system.linkedWeapon).toBe("");
  });
  it("старая копия без встроенной атаки — пара остаётся (единственное оружие)", () => {
    const item = { id: "g1", system: { linkedWeapon: "X" }, flags: { [NS]: { silverFangs: true, twinId: "abc" } } };
    expect(staleTwinOf(item, [])).toBe(null);
    expect(staleTwinOf(item, [{ type: "weapon", flags: { [NS]: { integralAttack: true, grantedByItem: "other" } } }])).toBe(null);
  });
});

describe("spendExpendable", () => {
  it("интегральная атака не расходуется", async () => {
    let deleted = false;
    const w = { system: { quantity: 1 }, flags: { [NS]: { integralAttack: true } }, delete: async () => { deleted = true; } };
    expect(await spendExpendable(w)).toBe(1);
    expect(deleted).toBe(false);
    const g = { system: { quantity: 1 }, flags: {}, delete: async () => { deleted = true; } };
    expect(await spendExpendable(g)).toBe(0);
    expect(deleted).toBe(true);
  });
});

describe("«Обновить мир»: встроенная атака старым Клыкам", () => {
  const entry = { actorVal: [], baseVal: [] };
  const packVal = [{ entries: [{ id: "ia08fv72FjBT3Z", kind: "integralAttack", equipSourceName: "Silver Fangs / Серебряные Клыки (укус)" }] }];
  const fangs = items => { const it = { id: "g1", type: "gear", name: "Silver Fangs / Серебряные Клыки", getFlag: () => undefined }; it.parent = { items: [it, ...items] }; return it; };
  it("само снаряжение выдаче не мешает; пара-оружие — мешает", () => {
    const upd = {};
    waiveNewOneShots(upd, fangs([]), entry, packVal);
    expect(upd).toEqual({});
    waiveNewOneShots(upd, fangs([{ id: "w", type: "weapon", name: "Silver Fangs / Серебряные Клыки" }]), entry, packVal);
    expect(upd[`flags.${NS}.equipWaived`]).toEqual(["ia08fv72FjBT3Z"]);
  });
  it("пара старого Сердца не расходуется (её удаление унесло бы Сердце)", async () => {
    const heart = { id: "h", flags: { [NS]: { bloodskullHeart: true } } };
    const twin = { system: { quantity: 1 }, flags: { [NS]: { twinOf: "h" } }, parent: { items: { get: () => heart } }, delete: async () => { throw new Error("удалена"); } };
    expect(await spendExpendable(twin)).toBe(1);
  });
});
