// S.b шагохода — Книга Машин, стр. 3: «(SPD, S+Un.S=S.b)». Un.S прибавляется
// к бонусу Силы, а не к самой Силе: Осквернитель «S 85+6=14».
import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { prepareVehicleDerived } from "../../module/rules/vehicle.mjs";

const derived = (strength, unnaturalS) => {
  const system = { chassis: { type: "walker", spd: 10, strength, unnaturalS }, size: 3, structure: { value: 1, max: 1 } };
  prepareVehicleDerived([], system);
  return system.derived;
};

describe("S.b шагохода по записям Книги Машин", () => {
  it.each([
    ["Осквернитель", 85, 6, 14],
    ["Хельбрут", 75, 7, 14],
    ["Кузнизверг", 65, 6, 12],
    ["Десантный Часовой", 55, 4, 9],
    ["Железноход", 50, 5, 10],
    ["без Un.S", 100, 0, 10],
    ["пустые поля", undefined, undefined, 0]
  ])("%s: S %s + Un.S %s = %s", (_name, s, unS, sb) => {
    expect(derived(s, unS).strengthBonus).toBe(sb);
  });

  it("вес подъёма — S.b×2", () => {
    expect(derived(85, 6).liftKg).toBe(28);
  });
});
