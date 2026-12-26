// Боеголовки торпед против таблицы Книги Пустоты v4 (гл. XIII): стрельба считает по
// TORPEDO_WARHEADS, и после обновления книги числа расходились (приёмка #611).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { TORPEDO_WARHEADS, torpedoProfile, torpedoPartCargo, getTorpedoWarhead, getTorpedoNav } from "../../module/constants/ship-combat.mjs";

const book = JSON.parse(fs.readFileSync(new URL("../../packs-src/books/void.json", import.meta.url), "utf8"));
const page = book.entries.find(e => e.name.startsWith("Глава XIII")).pages.find(p => p.name === "Торпеды").html;
const text = h => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/−/g, "-").replace(/\s+/g, " ").trim();
const rows = page.slice(page.indexOf("Таблица Боеголовок")).split("<tr>").map(r => [...r.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => text(m[1])));
const BOOK = { plasma: "Плазменная", boarding: "Абордажная", melta: "Мельта", virus: "Вирусная", vortex: "Вортексная", atomic: "Атомная",
  drukhari: "Кровопийца друкхари", sonic: "Звуковая эльдар", neutron: "Нейтронная эльдар", hacker: "Взломщик" };

describe("TORPEDO_WARHEADS = таблица книги", () => {
  it.each(TORPEDO_WARHEADS.map(w => [w.id, w]))("%s", (id, w) => {
    const row = rows.find(r => r[0] === BOOK[id]);
    expect(row, `строка «${BOOK[id]}»`).toBeTruthy();
    const [, props, spd, dmg, crit, rng, r] = row;
    expect({ spd: w.spd, rng: w.rng, r: w.r, crit: w.crit }).toEqual({ spd: Number(spd), rng: Number(rng), r: Number(r), crit: Number(crit) || 0 });
    expect(w.tp).toBe(Number(props.match(/Terminal Penetration \((\d+)\)/)?.[1] ?? 0));
    expect(!!w.ignoreArmour).toBe(/Penetrating \(Armour\)/.test(props));
    const flat = dmg.replace(/\s/g, "");
    expect(w.hits ? `(${w.hits})попаданийпо${w.dmg}` : w.dmg).toBe(/^\W*$/.test(flat) ? "" : flat);
  });
  it("вортексная и звуковая игнорируют броню, атомная бьёт пачкой", () => {
    expect(torpedoProfile("vortex", "standard")).toMatchObject({ ignoreArmour: true, tp: 0 });
    expect(torpedoProfile("atomic", "standard")).toMatchObject({ hits: "1d5+4", dmg: "1d10+6", crit: 9 });
  });
});

describe("груз для сборки торпеды", () => {
  const cargo = name => ({ type: "cargo", name });
  it("находится и по имени пака, и по прежнему", () => {
    const pack = cargo("Plasma Warhead / Плазменная боеголовка"), old = cargo("Боеголовка: Плазменная");
    expect(torpedoPartCargo([cargo("Топливо"), pack], getTorpedoWarhead("plasma"), "Боеголовка")).toBe(pack);
    expect(torpedoPartCargo([old], getTorpedoWarhead("plasma"), "Боеголовка")).toBe(old);
    expect(torpedoPartCargo([pack], getTorpedoWarhead("melta"), "Боеголовка")).toBeNull();
    const nav = cargo("Guidance System: Guided / Система наведения: Управляемая");
    expect(torpedoPartCargo([nav], getTorpedoNav("guided"), "Система наведения")).toBe(nav);
  });
  it("каждая боеголовка таблицы есть грузом в паке", () => {
    const dir = new URL("../../packs-src/ship-components/Снаряжение/Боеголовки/", import.meta.url);
    const names = fs.readdirSync(dir).filter(f => f !== "_Folder.json").map(f => JSON.parse(fs.readFileSync(new URL(encodeURIComponent(f), dir), "utf8")).name.split(" / ")[0]);
    expect(TORPEDO_WARHEADS.map(w => w.cargo).filter(n => !names.includes(n))).toEqual([]);
  });
});
