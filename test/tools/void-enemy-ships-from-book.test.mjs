// Корабли противника гл. XVI Книги Пустоты v4 (V4-1…V4-5): актор собран так,
// что «Корпус + узлы» дают ровно числа профиля книги — бонусы узлов с † не
// прибавляются второй раз.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readProfiles, buildActor, findNode, profileByHull, linkSquadronTable } from "../../tools/void-enemy-ships-from-book.mjs";
import { prepareShipDerived } from "../../module/rules/ship.mjs";
import { CREW_RATING_TABLE } from "../../module/constants/ship.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const book = JSON.parse(fs.readFileSync(path.join(root, "packs-src/books/void.json"), "utf8"));
const rows = readProfiles(book);
const derive = a => {
  const sys = structuredClone(a.system);
  prepareShipDerived(a.items.map(i => ({ type: i.type, name: i.name, system: structuredClone(i.system) })), sys);
  return sys.derived;
};

describe("корабли противника из гл. XVI", () => {
  it("все профили: 45 кораблей и чудовищ, 23 станции; левиафаны — T 90°", () => {
    expect(rows.filter(r => !r.station)).toHaveLength(45);
    expect(rows.filter(r => r.station)).toHaveLength(23);
    expect(rows.some(r => r.section === "Эльдар") && rows.some(r => r.section === "Друкхари")).toBe(true);
    const krakens = rows.filter(r => /Kraken/.test(r.name));
    expect(krakens.map(r => r.turn)).toEqual(["90°", "90°"]);
  });

  it("характеристики и HI актора равны профилю книги", () => {
    const bad = [];
    for (const r of rows) {
      const d = derive(buildActor(r, "F"));
      for (const k of ["speed", "manoeuvrability", "detection", "armour", "voidShields", "turretRating", "hdw"])
        if (d.chars[k] !== r.chars[k]) bad.push(`${r.name}: ${k} ${d.chars[k]} ≠ ${r.chars[k]}`);
      if (d.hullIntegrityMax !== r.hi) bad.push(`${r.name}: HI ${d.hullIntegrityMax} ≠ ${r.hi}`);
    }
    expect(bad).toEqual([]);
  });

  it("лист понимает Выучку и класс корпуса, аппараты заряжены торпедами", () => {
    const labels = CREW_RATING_TABLE.map(r => r.label), bad = [];
    for (const r of rows) {
      const a = buildActor(r, "F"), hull = a.items.find(i => i.type === "shipHull");
      if (a.system.crew.rating && !labels.includes(a.system.crew.rating)) bad.push(`${r.name}: Выучка ${a.system.crew.rating}`);
      if (/HI:/.test(hull.system.hullClass)) bad.push(`${r.name}: класс ${hull.system.hullClass}`);
      const tubes = a.items.some(i => i.type === "component" && i.system.weapon?.wType === "torpedo" && i.system.kind === "weapon");
      if (tubes !== a.items.some(i => i.type === "torpedo" && i.system.quantity > 0)) bad.push(`${r.name}: торпеды`);
    }
    expect(bad).toEqual([]);
    expect(rows.map(r => buildActor(r, "F").system.crew.rating).filter(Boolean)).toHaveLength(66);
  });

  it("узлы находятся по имени книги v4, синонимы и размер корпуса учтены", () => {
    expect(findNode("Одиночный массив", "voidShield", "фрегат").doc.name).toMatch(/^Single Shield Complex/);
    expect(findNode("Множественный массив", "voidShield", "крейсер").doc.name).toMatch(/^Multiple Shield Complex/);
    expect(findNode("«M-1.r» (Enduring Spirit (−1)†)", "lifeSustainer", "крейсер").doc.name).toMatch(/Mark 1\.r.*Cruisers/);
    expect(findNode("образца IV (как «Юпитер» класса 4)", "drive", "станция").doc.name).toMatch(/Jupiter.*4/);
  });

  it("оружие кракена: любой сектор, Опутывание описано", () => {
    const a = buildActor(rows.find(r => /Adult Kraken/.test(r.name)), "F");
    const tent = a.items.find(i => i.name === "Щупальце");
    // Позиция — килевая: по книге («Стрельба») килевые бьют во всех направлениях; корпус вмещает оба орудия.
    expect(tent.system.weapon).toMatchObject({ wType: "macrobattery", strength: 6, damage: "1d5+2", crit: 7, arc: "keel" });
    expect(a.items.find(i => i.type === "shipHull").system.hull.weaponCapacity).toBe("К2");
    expect(tent.system.notes).toContain("любой сектор");
    expect(tent.system.description).toContain("Опутывание:");
  });

  it("орудия по имени и типу, бюджеты как в профиле (QA V4)", () => {
    const a = buildActor(rows.find(r => /^Chaos Cruiser/.test(r.name)), "F");
    const guns = a.items.filter(i => i.system.kind === "weapon").map(i => i.name);
    expect(guns[0]).toMatch(/Плазменная батарея системы «Риза»/);
    const sys = structuredClone(a.system);
    prepareShipDerived(a.items.map(i => ({ type: i.type, name: i.name, system: i.system })), sys);
    expect([sys.derived.power.used, sys.derived.space.used, sys.derived.overBudget]).toEqual([78, 67, false]);
    const fort = buildActor(rows.find(r => /^Watch Fortress/.test(r.name)), "F");
    expect(fort.items.some(i => /Торпедный аппарат системы Марс/.test(i.name))).toBe(true);
  });

  it("таблица Готовых эскадр: бросок 1d10 и ссылки на корабли бестиария (V4-6)", () => {
    const page = book.entries.find(e => e.name.startsWith("Глава XVI")).pages[0].html;
    expect(page).toContain("[[/r 1d10 # Таблица Готовых эскадр]]");
    const ids = [...page.matchAll(/@UUID\[Compendium\.warhammer-dbc\.bestiary\.Actor\.(\w+)\]/g)].map(m => m[1]);
    expect(ids).toHaveLength(14);
    const files = fs.readdirSync(path.join(root, "packs-src/bestiary/Корабли_противника"), { recursive: true }).map(String);
    for (const id of new Set(ids)) expect(files.some(f => f.endsWith(`_${id}.json`)), id).toBe(true);
    expect(profileByHull(rows, "Огненный шторм").name).toMatch(/^Imperial Lance Frigate/);   // не «модифицированный»
    expect(linkSquadronTable(structuredClone(book), rows)).toBe(false);                      // повтор ничего не меняет
  });

  it("таблица орудий книги 24.12: строка на орудие, GR — боезапас или эскадрильи, «ПБ или ЛБ» по бортам", () => {
    const cruiser = rows.find(r => /^Chaos Cruiser/.test(r.name));
    expect(cruiser.weapons.map(w => [w.wc, w.gr, w.props])).toEqual([["НП", "60/60", "Vapourisation"], ["ПБ", "90/90", "Heretech (Warp)"], ["ЛБ", "90/90", "Heretech (Warp)"]]);
    const guns = a => a.items.filter(i => i.system.kind === "weapon").map(i => i.system);
    const heavy = guns(buildActor(rows.find(r => /^Chaos Heavy Cruiser/.test(r.name)), "F"));
    const hangar = heavy.find(s => s.weapon.wType === "bay");
    expect([hangar.weapon.noAmmo, /^Эскадрильи: Истребители/.test(hangar.notes)]).toEqual([true, true]);
    expect(heavy.filter(s => s.weapon.wType === "lance").every(s => s.weapon.noAmmo)).toBe(true);   // GR «—»
    const ork = guns(buildActor(rows.find(r => /^Spaceship/.test(r.name)), "F")).filter(s => s.weapon.arc !== "prow");
    expect(ork.map(s => s.weapon.arc)).toEqual(["star", "port", "star", "port"]);
    const rt = buildActor(rows.find(r => /^Rogue Trader's Ship/.test(r.name)), "F");
    expect(rt._id).toBe("oJJuJJTHVybT0zBv");   // прежний id «Фрегата вольного торговца»: ссылки миров целы
  });

  it("станции без хода: SPD 0 и HDW 0 (V4-3)", () => {
    for (const r of rows.filter(x => x.station)) {
      expect(r.chars.speed, r.name).toBe(0);
      expect(derive(buildActor(r, "F")).chars.hdw, r.name).toBe(0);
    }
  });
});
