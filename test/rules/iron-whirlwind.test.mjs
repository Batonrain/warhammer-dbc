// test/rules/iron-whirlwind.test.mjs — Киберпсалмы пачки Ж (core стр. 376–378).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { hasIronWhirlwind, ironWhirlwindCost } from "../../module/rules/iron-whirlwind.mjs";
import { solarConverters, jammedWeapons } from "../../module/combat/tech-miracle-fx.mjs";
import { techAttackSpec } from "../../module/rules/tech-attack-extras.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const byEn = en => allPackDocuments("tech-powers").map(d => d.doc).find(d => String(d.name).startsWith(`${en} /`));

describe("Псалом Железного Вихря", () => {
  const blade = { name: "Dendrite Blade / Дендрит-Лезвие" };
  const arm = { name: "Servo Arm / Серво-Рука" };
  it("обычный дендрит — 1 ⚙; Дендрит-Лезвие — ½ ⚙ с округлением вверх по Ходу", () => {
    expect(ironWhirlwindCost(arm, 0)).toEqual({ cost: 1, halves: 0 });
    expect(ironWhirlwindCost(blade, 0)).toEqual({ cost: 1, halves: 1 });
    expect(ironWhirlwindCost(blade, 1)).toEqual({ cost: 0, halves: 2 });
    expect(ironWhirlwindCost(blade, 2)).toEqual({ cost: 1, halves: 3 });
    expect(ironWhirlwindCost({ name: "Mechatendril / Мехатендрил" }, 1).cost).toBe(0);
  });
  it("работает только при Псалме у жреца", () => {
    expect(hasIronWhirlwind({ items: [{ type: "techPower", name: "Psalm of the Iron Whirlwind / Псалом Железного Вихря" }] })).toBe(true);
    expect(hasIronWhirlwind({ items: [{ type: "talent", name: "Psalm of the Iron Whirlwind" }] })).toBe(false);
  });
});

describe("разовые эффекты Киберпсалмов", () => {
  it("Солнечный Конвертер находится по имени импланта", () => {
    const actor = { items: [{ type: "implant", name: "Solar Converter / Солнечный Конвертер" }, { type: "implant", name: "Servo Arm" }] };
    expect(solarConverters(actor).map(i => i.name)).toEqual(["Solar Converter / Солнечный Конвертер"]);
  });
  it("Мозаика видит только заклинившее оружие", () => {
    const actor = { items: [{ type: "weapon", name: "a", system: { jammed: true } }, { type: "weapon", name: "b", system: { jammed: false } }] };
    expect(jammedWeapons(actor).map(i => i.name)).toEqual(["a"]);
  });
  it("данные пака: Разделение игнорирует АР; Пепельная Поступь — иммунитет к Горению и +30 к Уклонению", () => {
    expect(techAttackSpec(byEn("Psalm of the Parting")).ignoreArmour).toBe(true);
    const entries = byEn("Psalm of the Ashen Steps").flags["warhammer-dbc"].mechanics[0].entries;
    expect(entries.find(e => e.kind === "condition")).toMatchObject({ condKey: "burning", condMode: "immunity" });
    expect(entries.find(e => e.kind === "testMod")).toMatchObject({ modScope: "evasion", value: "30" });
  });
});
