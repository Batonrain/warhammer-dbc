// test/rules/tank-ace.test.mjs
//
// Tank Ace / Танковый Ас: Таланты Стрелка на орудии машины — свои у оператора с Талантом, и до ½ I.b (окр.▲)
// Талантов Стрелка командира с Талантом всему экипажу. Выстрел орудием идёт от актора-машины, поэтому без Таланта
// Таланты Стрелка на нём не действуют.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { hasTankAce, tankAceShareLimit, tankAceVehicleTalents } from "../../module/rules/tank-ace.mjs";
import { hasGunnerTalent, withVehicleGunnerTalents } from "../../module/rules/gunner-talents.mjs";

const talent = name => ({ type: "talent", name });
const person = (names, ib = 4) => ({ type: "character", items: names.map(talent),
  system: { characteristics: { int: { bonus: ib } } } });

describe("Танковый Ас", () => {
  it("Талант и предел передачи ½ I.b (окр.▲)", () => {
    expect(hasTankAce(person(["Tank Ace / Танковый Ас"]))).toBe(true);
    expect(hasTankAce(person(["Tank Commander"]))).toBe(false);
    expect(tankAceShareLimit(5)).toBe(3);
    expect(tankAceShareLimit(4)).toBe(2);
    expect(tankAceShareLimit(0)).toBe(0);
  });

  it("оператор с Танковым Асом — свои Таланты Стрелка; без него — ничего", () => {
    const op = person(["Tank Ace / Танковый Ас", "Crack Shot / Меткий Выстрел", "Applied Physics", "Deadeye Shot / Убийственный Выстрел"]);
    // Убийственный Выстрел требует галочки окна атаки — на орудии машины не работает (ревью 04.12 п.4).
    expect(tankAceVehicleTalents({ operator: op }).ids).toEqual(["crackShot", "appliedPhysics"]);
    const plain = person(["Crack Shot / Меткий Выстрел"]);
    expect(tankAceVehicleTalents({ operator: plain }).ids).toEqual([]);
  });

  it("командир с Танковым Асом передаёт первые ½ I.b своих Талантов Стрелка экипажу", () => {
    const cmd = person(["Tank Ace / Танковый Ас", "Crack Shot", "Deadeye Shot", "Applied Physics", "Saturation Fire"], 3);
    const gunner = person([]);
    const r = tankAceVehicleTalents({ operator: gunner, commander: cmd });
    expect(r.shared).toEqual(["crackShot", "appliedPhysics"]);
    expect(r.ids).toEqual(["crackShot", "appliedPhysics"]);
    // Командир сам за орудием — свои Таланты целиком (что работают на орудии), не только переданные.
    expect(tankAceVehicleTalents({ operator: cmd, commander: cmd }).ids).toEqual(["crackShot", "appliedPhysics", "saturationFire"]);
  });

  it("на выстреле машине разрешены только переданные Таланты и только на его время", async () => {
    const vehicle = { type: "vehicle", uuid: "Actor.tank", items: [] };
    expect(hasGunnerTalent(vehicle, "crackShot")).toBe(false);
    const inside = await withVehicleGunnerTalents(vehicle, ["crackShot"],
      async () => [hasGunnerTalent(vehicle, "crackShot"), hasGunnerTalent(vehicle, "doubleTap")]);
    expect(inside).toEqual([true, false]);
    expect(hasGunnerTalent(vehicle, "crackShot")).toBe(false);
  });
});
