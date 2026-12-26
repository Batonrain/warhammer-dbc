// test/rules/legion-start-gear.test.mjs
//
// М3В п.1 (Сергей 26.12, «сделать всё»): стартовое снаряжение по Культуре (Основная книга,
// «Черты Легионов»): I «Круги Внутри Кругов» — плазма +1 Качество (и ордена Прощённые,
// Неумолимая Охота), V Тёмные Охотники — Primary/SP/Bolt и не-силовая броня +1 Качество,
// VII Повелители Пламени — всё стартовое оружие и броня +1 Качество, III «Совершенство» —
// звуковое оружие на 1 Редкость меньше.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { cultureFxOf, startGearQualityUp, startGearRarityRelief, startGearNote } from "../../module/rules/legion-culture.mjs";
import { ITEM_FILTERS } from "../../module/apps/compendium-filters.mjs";

const astartes = geneSeed => ({ system: { race: "astartes", geneSeed: { legion: "", chapter: "", cultureLegion: "", cultureChapter: "", ...geneSeed } }, items: [] });
const weapon = (weaponType, quality = "common", name = "Ствол") => ({ name, type: "weapon", system: { weaponType, quality } });
const armor = (armorType, quality = "common") => ({ name: "Броня", type: "armor", system: { armorType, quality } });
const upped = (fx, obj) => { startGearQualityUp(fx, obj); return obj.system.quality; };

describe("Качество стартового снаряжения по Культуре", () => {
  it("Тёмные Ангелы и их ордена: плазма на ступень выше, болтер — нет; Высшее не растёт", () => {
    for (const g of [{ legion: "I" }, { legion: "I", chapter: "absolution" }, { legion: "I", chapter: "vengeance" }]) {
      const fx = cultureFxOf(astartes(g));
      expect(upped(fx, weapon("plasma"))).toBe("good");
      expect(upped(fx, weapon("bolt"))).toBe("common");
    }
    expect(upped(cultureFxOf(astartes({ legion: "I" })), weapon("plasma", "best"))).toBe("best");
  });
  it("Тёмные Охотники: примитивное, твёрдотельное, болтерное и не-силовая броня", () => {
    const fx = cultureFxOf(astartes({ legion: "V", chapter: "darkhunters" }));
    expect(["primitive", "solid", "bolt", "plasma"].map(t => upped(fx, weapon(t)))).toEqual(["good", "good", "good", "common"]);
    expect(upped(fx, armor("flak"))).toBe("good");
    expect(upped(fx, armor("power"))).toBe("common");
  });
  it("Повелители Пламени: любое оружие и броня", () => {
    const fx = cultureFxOf(astartes({ legion: "VII", chapter: "firelords" }));
    expect(upped(fx, weapon("melta", "poor"))).toBe("common");
    expect(upped(fx, armor("power"))).toBe("good");
    expect(upped(fx, { name: "Аптечка", type: "gear", system: { quality: "common" } })).toBe("common");
  });
  it("без Культуры — ничего", () => {
    expect(upped({}, weapon("plasma"))).toBe("common");
  });
});

describe("Редкость звукового оружия у Детей Императора", () => {
  const fx = cultureFxOf(astartes({ legion: "III" }));
  it("звуковое — на 1 меньше, прочее — как есть", () => {
    expect(startGearRarityRelief(fx, { name: "Sonic Blaster / Звуковой Бластер" })).toBe(1);
    expect(startGearRarityRelief(fx, { name: "Blastmaster [Alt] / Бластмастер [Альт]" })).toBe(1);
    expect(startGearRarityRelief(fx, { name: "Bolter / Болтер" })).toBe(0);
    expect(startGearRarityRelief({}, { name: "Sonic Blaster / Звуковой Бластер" })).toBe(0);
  });
  it("фильтр Обозревателя: потолок R2 пропускает Звуковой Бластер (R3) только с поблажкой", () => {
    const it = { name: "Sonic Blaster / Звуковой Бластер", availability: 3 };
    expect(ITEM_FILTERS.maxAvailability(it, 2)).toBe(false);
    expect(ITEM_FILTERS.maxAvailability(it, { max: 2, relief: e => startGearRarityRelief(fx, e) })).toBe(true);
    expect(ITEM_FILTERS.maxAvailability({ name: "Bolter / Болтер", availability: 3 }, { max: 2, relief: e => startGearRarityRelief(fx, e) })).toBe(false);
  });
  it("пометка для мастера создания", () => {
    expect(startGearNote(fx)).toMatch(/Совершенство.*звуков/i);
    expect(startGearNote(cultureFxOf(astartes({ legion: "I" })))).toMatch(/Круги Внутри Кругов.*плазм.*\+1 Качество/i);
    expect(startGearNote({})).toBe("");
  });
});
