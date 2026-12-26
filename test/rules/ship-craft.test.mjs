// Эскадрильи малых судов (Книга Пустоты v4, гл. V, V5-10).
import { describe, it, expect } from "vitest";
import { wingBonus, bomberTurretPenalty, craftLostDetailed } from "../../module/rules/ship-craft.mjs";

describe("эскадрильи", () => {
  it("крыло: +5 за доп. эскадрилью, у половинной силы — за каждые две", () => {
    expect([wingBonus(1), wingBonus(3), wingBonus(3, true), wingBonus(4, true), wingBonus(5, true)]).toEqual([0, 10, 5, 5, 10]);
  });
  it("бомбардировщики: −10×TR цели", () => {
    expect([bomberTurretPenalty(3), bomberTurretPenalty(0)]).toEqual([-30, 0]);
  });
  it("детальные потери: 1d10 − ⌊SR/2⌋, от 0 до размера эскадрильи", () => {
    expect([craftLostDetailed(7, 5, 20), craftLostDetailed(2, 10, 20), craftLostDetailed(10, 0, 8)]).toEqual([5, 0, 8]);
  });
});
