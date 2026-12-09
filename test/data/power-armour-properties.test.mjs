// test/data/power-armour-properties.test.mjs
//
// wdbc-x1nz.4 — корбук, «Силовая броня» (стр. 233): «Вся силовая броня имеет
// свойства Hard, Heavy и Sealed… Броня имеет модификации Thermal, Foam Sealant,
// Thrusters и Cooler». До правки у силовой брони в паке этих свойств не было:
// Закрытая не давала иммунитета к химии по коже, Тяжёлая — штрафа к Stealth.
//
// Исключения из текста книги: Мк VI Корвус «не получает обычного штрафа на
// тесты Stealth» — без Heavy; Мк II Крестовый Поход и Мк III Железный — «штраф
// к тестам Stealth увеличивается до −20» (Heavy −10 и ещё −10 записью).
// Эльдарская броня с armorType "power" (Азуриане/Друкхари) — вне этого правила.

import { describe, it, expect } from "vitest";
import { allPackDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const CORE = ["Mk VIII Errant", "Mk X Primaris", "Mk VI Corvus", "Aegis Armour", "Mk IV Maximus",
  "Mk II Crusade", "Artificer Armour", "Mk III Iron", "Mk V Heresy", "Mk VII Aquila",
  "Mk III Indominus", "Mk I Saturnyne", "Terminator Aegis", "Mk IV Tartaros", "Mk II Cataphractii",
  "Power Armour", "Vrantine Armour", "Sabbat Power Armour", "Dragon Scale", "Light Power Armour"];

const en = doc => String(doc.name).split(" / ")[0].trim();
const entries = doc => (doc.flags?.["warhammer-dbc"]?.mechanics ?? []).flatMap(g => g.entries ?? []);

describe("силовая броня корбука в паке", () => {
  const docs = allPackDocuments("armor").map(({ doc }) => doc)
    .filter(d => d.type === "armor" && CORE.includes(en(d)));

  it("найдены все образцы", () => {
    expect(new Set(docs.map(en))).toEqual(new Set(CORE));
  }, PACK_SCAN_TIMEOUT);

  it("Hard и Sealed у всех, Heavy у всех, кроме Корвуса", () => {
    for (const d of docs) {
      const p = d.system.properties ?? [];
      expect(p, en(d)).toContain("hard");
      expect(p, en(d)).toContain("sealed");
      if (en(d) === "Mk VI Corvus") expect(p, en(d)).not.toContain("heavy");
      else expect(p, en(d)).toContain("heavy");
    }
  }, PACK_SCAN_TIMEOUT);

  it("встроенный Охладитель — запись burningGrace на самой броне", () => {
    for (const d of docs) expect(entries(d).some(e => e.kind === "burningGrace"), en(d)).toBe(true);
  }, PACK_SCAN_TIMEOUT);

  it("Крестовый Поход и Железный: ещё −10 к Stealth сверх Heavy", () => {
    for (const d of docs.filter(x => ["Mk II Crusade", "Mk III Iron"].includes(en(x)))) {
      const m = entries(d).find(e => e.kind === "testMod" && e.skillKey === "stealth");
      expect(m?.value, en(d)).toBe(-10);
    }
  }, PACK_SCAN_TIMEOUT);
});
