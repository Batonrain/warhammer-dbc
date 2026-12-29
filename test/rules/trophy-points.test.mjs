// test/rules/trophy-points.test.mjs
//
// Очки Трофеев Мастера Казней (Sahara task-bbe1, решение владельца 27.10.2026): пул на акторе
// system.trophyPoints {value, max}. Книга (Собиратель Трофеев, Трофеи Приговора/Триумфа): +1 очко
// за убитого офицера/чемпиона/чудовище (по усмотрению ГМа), максимум P.b; тратятся Туманным
// Прыжком и Окончательной Казнью. Тест — на НАСТОЯЩЕЙ схеме персонажа и документах пака.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import {
  hasTrophyPoints, trophyMax, trophyValue, trophyUpdate
} from "../../module/rules/trophy-points.mjs";
import { resourcePoolDef, resourcePoolsView, resourceSpendUpdates } from "../../module/rules/resource-pools.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
function packDoc(dir, idTail) {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => {
    const p = path.join(d, f.name);
    return f.isDirectory() ? walk(p) : (f.name.endsWith(`_${idTail}.json`) ? [p] : []);
  });
  const [file] = walk(path.join(ROOT, "packs-src", dir));
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
const TROPHY_TAKER = () => packDoc("traits", "tsDD6o4bwQ6Nxawy");
const MIST_LEAP = () => packDoc("talents", "GT0mCLQ13cgAwr9y");
const FINAL_EXECUTION = () => packDoc("talents", "WVsAgRZSj7cPhzoM");
const CLERK = () => ({ name: "Hammer / Молот", type: "gear", system: {} });

/** Персонаж из настоящей схемы; производные считает настоящий prepareDerivedData. */
function characterWith(docs = [], { perBonus = 4, value = 0 } = {}) {
  const system = new ACTOR_DATA_MODELS.character({}).toObject();
  system.characteristics.per.base = perBonus * 10; // Бонус считает сам пересчёт листа: база 50 → P.b 5
  system.trophyPoints.value = value;
  const items = docs.map((d, i) => ({ id: `i${i}`, name: d.name, type: d.type, system: d.system, flags: d.flags ?? {}, getFlag: () => undefined }));
  items.get = () => null;
  const actor = { type: "character", name: "Мастер Казней", system, items, getFlag: () => undefined };
  WarhammerActor.prototype.prepareDerivedData.call(actor);
  return actor;
}

describe("схема: пул Очков Трофеев", () => {
  it("у настоящего персонажа есть system.trophyPoints {value:0, max:0} (миграция не нужна)", () => {
    const sys = new ACTOR_DATA_MODELS.character({}).toObject();
    expect(sys.trophyPoints).toEqual({ value: 0, max: 0 });
    for (const type of ["daemon", "demonPrince", "minion"]) {
      expect(new ACTOR_DATA_MODELS[type]({}).toObject().trophyPoints).toEqual({ value: 0, max: 0 });
    }
  });
});

describe("кому положены Очки Трофеев (по настоящим документам пака)", () => {
  it("Собиратель Трофеев (Черта), Туманный Прыжок и Окончательная Казнь (Таланты) — да; прочее — нет", () => {
    expect(hasTrophyPoints(characterWith([TROPHY_TAKER()]))).toBe(true);
    expect(hasTrophyPoints(characterWith([MIST_LEAP()]))).toBe(true);
    expect(hasTrophyPoints(characterWith([FINAL_EXECUTION()]))).toBe(true);
    expect(hasTrophyPoints(characterWith([CLERK()]))).toBe(false);
    expect(hasTrophyPoints(characterWith([]))).toBe(false);
  });

  it("тёзка по подстроке не получает пул: «Hex-Marked Prey / Проклятая Метка» (Шаман Зверолюдей) — нет; точное «Marked Prey» — да", () => {
    const hex = packDoc("talents", "J0Px3fx7v1bttlhg");
    expect(hex.name).toContain("Hex");
    expect(hasTrophyPoints(characterWith([hex]))).toBe(false);
    const marked = { name: "Marked Prey / Отмеченная Добыча", type: "talent", system: {} };
    expect(hasTrophyPoints(characterWith([marked]))).toBe(true);
  });

  it("тексты в паке действительно говорят про Очки Трофеев (гейт не на пустом месте)", () => {
    for (const d of [TROPHY_TAKER(), MIST_LEAP(), FINAL_EXECUTION()]) {
      expect(String(d.system.benefit)).toMatch(/Очк[а-я]* Трофе|очк[а-я]* Трофе/i);
    }
    expect(TROPHY_TAKER().system.benefit).toContain("P.b"); // «макс. P.b»
  });
});

describe("максимум и зажим", () => {
  it("максимум = P.b у носителя, 0 у остальных", () => {
    expect(trophyMax(characterWith([TROPHY_TAKER()], { perBonus: 5 }))).toBe(5);
    expect(trophyMax(characterWith([CLERK()], { perBonus: 5 }))).toBe(0);
  });

  it("накопленное выше максимума срезается при чтении; без источника — 0", () => {
    expect(trophyValue(characterWith([TROPHY_TAKER()], { perBonus: 4, value: 9 }))).toBe(4);
    expect(trophyValue(characterWith([TROPHY_TAKER()], { perBonus: 4, value: 2 }))).toBe(2);
    expect(trophyValue(characterWith([CLERK()], { perBonus: 4, value: 3 }))).toBe(0);
  });
});

// М1Б (Сергей 26.12): Трофеи — общий пул ресурсов (system.resourcePools.trophy), как Жажда и Месть.
// Старое поле system.trophyPoints.value читается, пока пул ни разу не записан, — накопленное не теряется.
describe("Трофеи на общем механизме пулов", () => {
  it("пул «trophy» виден общим механизмом: максимум P.b, подпись, на листе — с кнопками Трофеев", () => {
    const a = characterWith([TROPHY_TAKER(), { name: "Marked Prey / Отмеченная Добыча", type: "talent", system: {} }], { perBonus: 5, value: 3 });
    const d = resourcePoolDef(a, "trophy");
    expect(d).toMatchObject({ key: "trophy", max: 5, label: "Трофеи" });
    const v = resourcePoolsView(a).find(p => p.key === "trophy");
    expect(v).toMatchObject({ value: 3, max: 5 });
    expect(v.actions.map(x => x.action)).toEqual(["trophyMarkPrey"]);
    expect(resourcePoolDef(characterWith([CLERK()]), "trophy")).toBeNull();
  });
  it("старое поле читается до первой записи; запись идёт в пул, и пул главнее", () => {
    const a = characterWith([TROPHY_TAKER()], { perBonus: 4, value: 2 });
    expect(trophyUpdate(a, +1)).toEqual({ "system.resourcePools.trophy": 3 });
    a.system.resourcePools.trophy = 1;
    expect(trophyValue(a)).toBe(1);
    expect(resourceSpendUpdates(a, "trophy", 1).update).toMatchObject({ "system.resourcePools.trophy": 0 });
  });
});

describe("trophyUpdate: начисление/трата с зажимом в 0…P.b", () => {
  const holder = (value, perBonus = 4) => characterWith([TROPHY_TAKER()], { perBonus, value });

  it("+1, −1, зажим сверху и снизу; ничего менять не надо — null", () => {
    expect(trophyUpdate(holder(2), +1)).toEqual({ "system.resourcePools.trophy": 3 });
    expect(trophyUpdate(holder(2), -1)).toEqual({ "system.resourcePools.trophy": 1 });
    expect(trophyUpdate(holder(4), +1)).toBeNull();
    expect(trophyUpdate(holder(0), -1)).toBeNull();
    expect(trophyUpdate(holder(3), +9)).toEqual({ "system.resourcePools.trophy": 4 });
    expect(trophyValue(holder(3))).toBe(3);
  });

  it("не носитель — null (пул ему не положен)", () => {
    expect(trophyUpdate(characterWith([CLERK()], { value: 0 }), +1)).toBeNull();
  });
});

// ── Начисление за убитую цель (Трофеи Триумфа) ────────────────────────────────────────────────────
import { hasTrophiesOfTriumph, trophyAwardAmount } from "../../module/rules/trophy-points.mjs";
const TRIUMPH = () => packDoc("talents", "phgjbXThNP6w7Bhr");

describe("начисление: Собиратель Трофеев +1, Трофеи Триумфа 2/3/4 по Inf цели", () => {
  it("текст Трофеев Триумфа в паке — те самые пороги (30-59 → 2, 60-79 → 3, 80+ → 4)", () => {
    const text = String(TRIUMPH().system.benefit);
    expect(text).toMatch(/30-59[^.]*2 очка/);
    expect(text).toMatch(/60-79[^.]*3 очка/);
    expect(text).toMatch(/80\+[^.]*4 очка/);
  });

  it("hasTrophiesOfTriumph: по Таланту, не по Черте-тёзке", () => {
    expect(hasTrophiesOfTriumph(characterWith([TRIUMPH()]))).toBe(true);
    expect(hasTrophiesOfTriumph(characterWith([TROPHY_TAKER()]))).toBe(false);
    expect(hasTrophiesOfTriumph({ items: [{ type: "trait", name: "Trophies of Triumph / Трофеи Триумфа" }] })).toBe(false);
  });

  it("без Триумфа всегда 1; с Триумфом по порогам Inf; ниже 30 — прежнее 1", () => {
    expect(trophyAwardAmount({ triumph: false, inf: 85 })).toBe(1);
    expect(trophyAwardAmount({ triumph: true, inf: 29 })).toBe(1);
    expect(trophyAwardAmount({ triumph: true, inf: 30 })).toBe(2);
    expect(trophyAwardAmount({ triumph: true, inf: 59 })).toBe(2);
    expect(trophyAwardAmount({ triumph: true, inf: 60 })).toBe(3);
    expect(trophyAwardAmount({ triumph: true, inf: 79 })).toBe(3);
    expect(trophyAwardAmount({ triumph: true, inf: 80 })).toBe(4);
    expect(trophyAwardAmount({ triumph: true, inf: 100 })).toBe(4);
    expect(trophyAwardAmount({ triumph: true, inf: undefined })).toBe(1);
  });

  it("носитель только Трофеев Триумфа тоже владеет пулом (Талант входит в список носителей)", () => {
    expect(hasTrophyPoints(characterWith([TRIUMPH()]))).toBe(true);
  });
});
