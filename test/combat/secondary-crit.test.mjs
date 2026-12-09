// test/combat/secondary-crit.test.mjs
//
// «Раны» (wdbc-x1nz.2.85): при КАЖДОМ получении Отрицательных Ран —
// Критический Эффект по итоговому числу, месту и виду урона, не только от
// удара оружием. Блок тот же, что у основного пути урона.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { secondaryCritHtml } from "../../module/combat/secondary-crit.mjs";
import { getCriticalEffect } from "../../critical-tables.mjs";

const actor = { uuid: "Actor.a", items: [], system: {}, getFlag: () => undefined, async setFlag() {} };

describe("secondaryCritHtml", () => {
  it("ушёл в минус — строка таблицы по виду урона и месту", async () => {
    const html = await secondaryCritHtml(actor, { gotCritical: true, newCritical: 2 }, { damageType: "energy", hitLocation: "Торс" });
    expect(html).toContain("Критический урон");
    expect(html).toContain(getCriticalEffect("energy", "Торс", 2));
  });

  it("вид урона решает таблицу — яд идёт по Химической", async () => {
    const html = await secondaryCritHtml(actor, { gotCritical: true, newCritical: 3 }, { damageType: "chemical", hitLocation: "Л. Рука" });
    expect(html).toContain(getCriticalEffect("chemical", "Л. Рука", 3));
  });

  it("минуса не прибавилось — пусто", async () => {
    expect(await secondaryCritHtml(actor, { gotCritical: false, newCritical: 0 }, { damageType: "energy" })).toBe("");
  });
});

// Существо из Кошмаров (core-12-m п.9): вторичный крит тоже игнорируется, кроме смерти.
describe("secondaryCritHtml у Существа из Кошмаров", () => {
  it("пилюль и кнопок штрафов нет, строка «игнорируется»", async () => {
    const son = { ...actor, items: [{ type: "trait", name: "Stuff of Nightmares / Существо из Кошмаров", system: {}, flags: {} }] };
    const plain = await secondaryCritHtml(actor, { gotCritical: true, newCritical: 2 }, { damageType: "energy", hitLocation: "Торс" });
    const html = await secondaryCritHtml(son, { gotCritical: true, newCritical: 2 }, { damageType: "energy", hitLocation: "Торс" });
    expect(html).toContain("Существо из Кошмаров");
    expect(html).not.toMatch(/wh-crit-(pill|penalty|extra)-btn|wh-crit-pill/);
    expect(plain).toMatch(/wh-crit-/);
  });
});
