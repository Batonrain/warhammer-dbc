// test/rules/demon-weapon-w.test.mjs — точная W демона в оружии (core стр. 429–430 «W демона»;
// справка Аудита core-9, решение Сергея 03.12): где демон-актор известен, его W записывается
// в daemonWeapon.demonW; где нет — 0 (прежнее 10×W.b), и старое значение не переживает перезапись.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { ringOfBloodWeaponUpdate } from "../../module/rules/blood-smith-talents.mjs";

const read = p => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

describe("demonW: откуда берётся", () => {
  it("Ловушка Хазофета — W демона-актора", () => {
    expect(read("module/combat/runic-weaves.mjs")).toMatch(/demonW: Number\(ch\.wp\?\.total\) \|\| 0/);
  });
  it("Мимолётная Одержимость — W печати, снятие обнуляет", () => {
    const src = read("module/combat/insorcist.mjs");
    expect(src).toContain(`"system.daemonWeapon.demonW": Number(seal.wp) || 0`);
    expect(src).toContain(`"system.daemonWeapon.demonWb": 0, "system.daemonWeapon.demonW": 0,`);
  });
  it("вселение целым объектом пишет demonW, чтобы старое значение не осталось", () => {
    expect(read("module/apps/demon-weapon-forge.mjs")).toMatch(/demonW: Math\.max\(0, Number\(demonW\) \|\| 0\)/);
    expect(read("module/apps/armiger-weapon.mjs")).toMatch(/demonW: Number\(src\?\.system\?\.characteristics\?\.wp\?\.total\) \|\| 0,/);
  });
  it("Кольцо Крови: первый демон — demonW 0 целым объектом, второй — общая W неизвестна, 0", () => {
    const add = (d, n) => `${d}+${n}`;
    const first = ringOfBloodWeaponUpdate({ damage: "1d10", penetration: 2, weaponProps: [], daemonWeapon: { bound: false, demonW: 55 } }, { name: "Д1", wb: 4 }, add);
    expect(first.update["system.daemonWeapon"].demonW).toBe(0);
    const second = ringOfBloodWeaponUpdate({ damage: "1d10", penetration: 2, daemonWeapon: { bound: true, demonWb: 4, demonW: 47 } }, { name: "Д2", wb: 3 }, add);
    expect(second.update["system.daemonWeapon.demonW"]).toBe(0);
    expect(second.update["system.daemonWeapon.demonWb"]).toBe(7);
  });
});
