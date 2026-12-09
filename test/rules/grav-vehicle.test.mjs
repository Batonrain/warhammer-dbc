// test/rules/grav-vehicle.test.mjs — Grav по технике (стр. 167).
import { describe, it, expect } from "vitest";
import { gravVehicleEffect, gravStopped } from "../../module/rules/grav-vehicle.mjs";
import { prepareVehicleDerived } from "../../module/rules/vehicle.mjs";

const veh = (size, type, manoeuvreMod = 0) => ({ system: { size, derived: { chassisType: type, manoeuvreMod } } });

describe("Грав по технике", () => {
  it("Размер 3, гусеницы — 6 непоглощаемого, без теста пилота", () => {
    expect(gravVehicleEffect(veh(3, "tracked"))).toMatchObject({ immune: false, damage: 6, pilotFail: null });
  });
  it("Шагоход — тест пилота −10 с Манёвренностью, провал — Опрокидывается", () => {
    expect(gravVehicleEffect(veh(2, "walker", 5))).toMatchObject({ damage: 4, pilotFail: "Опрокидывается", pilotMod: -5 });
  });
  // QA 07.12: Опустошитель (Манёвренность 30, скиммер +10) — +30, а не −10: книга «Operate(A)–10 (с модификатором Маневренности)».
  it("Опустошитель: −10 и Манёвренность +40 = Operate(A)+30, провал — Крушение", () => {
    const system = { size: 3, manoeuvrability: 30, chassis: { spd: 30, type: "skimmer" }, structure: { value: 10, max: 10 } };
    prepareVehicleDerived([], system, {});
    expect(gravVehicleEffect({ system })).toMatchObject({ pilotFail: "терпит Крушение", pilotMod: 30 });
  });
  it("Размер 4+ — иммунитет", () => {
    expect(gravVehicleEffect(veh(4, "tracked")).immune).toBe(true);
  });
  it("метка до конца Раунда: SPD 0", () => {
    const flags = { "warhammer-dbc": { gravStoppedUntil: 105 } };
    expect(gravStopped(flags, 100)).toBe(true);
    expect(gravStopped(flags, 105)).toBe(false);
    const system = { chassis: { spd: 12, type: "tracked" }, structure: { value: 10, max: 10 } };
    prepareVehicleDerived([], system, { gravStopped: true });
    expect(system.derived.effSpd).toBe(0);
  });
});
