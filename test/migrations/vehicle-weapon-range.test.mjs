// test/migrations/vehicle-weapon-range.test.mjs — орудия техники с Rng вдвое меньше книжного
// (Волькитовый Разрядник Триароса 75 → 150, Книга Машин стр. 78).
import { describe, it, expect } from "vitest";
import { vehicleWeaponRangeUpdate } from "../../module/migrations/vehicle-weapon-range.mjs";

const lib = new Map([["volkite charger / волькитовый разрядник", 150]]);
const w = (range, name = "Volkite Charger / Волькитовый Разрядник") => ({ id: "w", type: "weapon", name, system: { range } });

describe("Дальность орудий техники", () => {
  it("75 → 150", () => expect(vehicleWeaponRangeUpdate(w(75), lib)).toEqual({ _id: "w", "system.range": 150 }));
  it("уже 150 — не трогает", () => expect(vehicleWeaponRangeUpdate(w(150), lib)).toBeNull());
  it("ручная правка 100 — не трогает", () => expect(vehicleWeaponRangeUpdate(w(100), lib)).toBeNull());
  it("неизвестное орудие — не трогает", () => expect(vehicleWeaponRangeUpdate(w(75, "Своё"), lib)).toBeNull());
});

// Сторож пака: ни у одного встроенного орудия техники Rng не вдвое меньше библиотечного.
import fs from "node:fs";
import path from "node:path";
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name))
  : e.name.endsWith(".json") && e.name !== "_Folder.json" ? [path.join(d, e.name)] : []);
// Встроенные орудия Дредноутов со своей книжной строкой, вдвое короче библиотечной (аудит 25.12, порция 4):
// Шторм-Болтер 80 м (Книга Машин стр. 59, 61), Мультимельта и Тяжёлый Огнемёт руки Кастраферума (стр. 59).
const OWN_BOOK_ROW = new Set(["Castraferum / Кастраферум: Storm Bolter / Шторм-Болтер", "Castraferum / Кастраферум: Multimelta / Мультимельта",
  "Castraferum / Кастраферум: Heavy Flamer / Тяжёлый Огнемёт", "Contemptor / Контемптор: Storm Bolter / Шторм-Болтер",
  // Добавка Аудита по Книге Машин: дредноутные орудия Хельбрута (стр. 59) и Хавок Контемптора (стр. 61).
  "Helbrute / Хельбрут: Combi-Bolter / Комби-Болтер", "Helbrute / Хельбрут: Multimelta / Мультимельта",
  "Helbrute / Хельбрут: Heavy Flamer / Тяжёлый Огнемёт", "Contemptor / Контемптор: Havoc Launcher / Гранатомёт Хавок"]);
describe("Пак техники сходится с библиотекой орудий", () => {
  it("нет орудий с половинной дальностью", () => {
    const libMap = new Map();
    for (const f of walk("packs-src/vehicle-weapons")) {
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      if (j.type === "weapon") libMap.set(j.name.trim().toLowerCase(), Number(j.system?.range) || 0);
    }
    const bad = [];
    for (const f of walk("packs-src/vehicles")) {
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      for (const it of j.items ?? []) if (vehicleWeaponRangeUpdate({ ...it, id: it._id }, libMap) && !OWN_BOOK_ROW.has(`${j.name}: ${it.name}`)) bad.push(`${j.name}: ${it.name}`);
    }
    expect(bad).toEqual([]);
  });
});
