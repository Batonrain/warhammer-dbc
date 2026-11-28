// test/data/vehicle-weapon-source-size.test.mjs
//
// 587-3: у орудий техники записан Размер машины-носителя (vehicleMount.sourceSize) —
// Ординатор берёт в руки только орудия с машин Размера 3 и меньше. Образцы по Книге
// Машин: Пушка Гибельный Клинок — только сверхтяжёлый танк (5); Лазпушка стоит и на
// Хищнике, значит наименьший носитель — до 3.

import { describe, it, expect } from "vitest";
import { allPackDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const en = d => String(d.name).split(" / ")[0].trim();

describe("Размер машины-носителя у орудий техники", () => {
  const docs = allPackDocuments("vehicle-weapons").map(({ doc }) => doc).filter(d => d.type === "weapon");
  it("поле есть у всех орудий пака", () => {
    for (const d of docs) expect(Object.hasOwn(d.system.vehicleMount ?? {}, "sourceSize"), en(d)).toBe(true);
  }, PACK_SCAN_TIMEOUT);
  it("образцы книги", () => {
    const by = n => docs.find(d => en(d) === n)?.system.vehicleMount.sourceSize;
    expect(by("Baneblade Cannon")).toBe(5);
    expect(by("Lascannon")).toBeLessThanOrEqual(3);
  }, PACK_SCAN_TIMEOUT);
});
