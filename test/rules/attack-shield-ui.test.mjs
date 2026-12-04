import { describe, it, expect } from "vitest";
import { activeShieldTypes, shieldBypassOptions, shieldBypassMod, targetOpenHelmet, FACE_AIM } from "../../module/rules/attack-shield-ui.mjs";

const shield = (shieldType, { equipped = true, status = "active" } = {}) => ({ type: "forcefield", system: { shieldType, equipped, status } });
const target = items => ({ items });

describe("обход щита цели (стр. 240)", () => {
  it("активные щиты: выключенный или перегруженный не считается", () => {
    expect([...activeShieldTypes(target([shield("dome"), shield("penetrating", { status: "overloaded" }), shield("deflector", { equipped: false })]))]).toEqual(["dome"]);
  });

  it("купол: рукопашная Rng 0 или стрельба — да; рукопашная с длинным оружием — нет", () => {
    const t = target([shield("dome")]);
    expect(shieldBypassOptions({ targetActor: t, isMelee: true, meleeRange: 0 }).dome).toBe(true);
    expect(shieldBypassOptions({ targetActor: t, isMelee: false }).dome).toBe(true);
    expect(shieldBypassOptions({ targetActor: t, isMelee: true, meleeRange: 1 }).dome).toBe(false);
  });

  it("Сквозной щит: только рукопашная; без щита — галочек нет", () => {
    const t = target([shield("penetrating")]);
    expect(shieldBypassOptions({ targetActor: t, isMelee: true, meleeRange: 2 })).toEqual({ dome: false, penetrating: true });
    expect(shieldBypassOptions({ targetActor: t, isMelee: false }).penetrating).toBe(false);
    expect(shieldBypassOptions({ targetActor: target([]), isMelee: true })).toEqual({ dome: false, penetrating: false });
  });

  it("−20 к попаданию; Выпад сквозь щит — только при выбранном Выпаде", () => {
    expect(shieldBypassMod("dome", "standard")).toBe(-20);
    expect(shieldBypassMod("penetrating", "thrust")).toBe(-20);
    expect(shieldBypassMod("penetrating", "swift")).toBe(0);
    expect(shieldBypassMod("", "thrust")).toBe(0);
  });
});

describe("Лицо (−30) по открытому шлему", () => {
  it("шлем Open надет — пункт есть; снят или другой — нет", () => {
    const open = { type: "armor", system: { equipped: true, properties: ["open"] } };
    expect(targetOpenHelmet(target([open]))).toBe(true);
    expect(targetOpenHelmet(target([{ ...open, system: { ...open.system, equipped: false } }]))).toBe(false);
    expect(targetOpenHelmet(target([{ type: "armor", system: { equipped: true, properties: ["sealed"] } }]))).toBe(false);
    expect(FACE_AIM).toMatchObject({ value: "face", penalty: -30 });
  });
});
