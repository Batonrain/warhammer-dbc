// tools/void-navigator-mutations-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Мутации навигаторов Книги Пустоты v4 (гл. X, Таблица Мутаций навигаторов
//  1d100) → предметы mutation в packs-src/mutations/Мутации_навигаторов.
//  Текст и диапазон — из книги; Механика — по карте MECH ниже (Черты пака,
//  характеристики, навыки, Раны, бонусы к тестам). Что Механикой не выражено,
//  названо в notes. Мутация ищется по имени, _id не меняется.
//
//  Запуск: node tools/void-navigator-mutations-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "packs-src/mutations/Мутации_навигаторов");
const DRY = process.argv.includes("--dry");
export const SOURCE = "DoomBC — Книга Пустоты, Глава X: Навигаторы, «Мутации навигаторов»";

const TRAIT = {
  darkSight: ["MlSi5w3BAFj20nYV", "Dark Sight / Ночное Зрение", false],
  sturdy:    ["ZPrppKroO0nNHfMf", "Sturdy / Надёжный", false],
  fear:      ["ntYh2fH5Tv8GH4qA", "Fear / Страх (X)", true],
  natural:   ["SvLCLe1hbxSaWy3s", "Natural Weapons / Естественное Оружие", true],
  unnatA2:   ["0zmGhvlJeH3sYKEY", "Unnatural A (+2) / Сверхъест. Ловкость", false],
  regen:     ["6cf11ucGdzYt6ndt", "Regeneration / Регенерация (X)", true]
};
const trait = (key, rating = "", specialization = "") => {
  const [id, sourceName, sourceHasRating] = TRAIT[key];
  return { kind: "trait", sourceUuid: `Compendium.warhammer-dbc.traits.Item.${id}`, sourceName,
    sourceImg: "systems/warhammer-dbc/assets/item-icons/trait.svg", sourceHasRating, rating, specialization };
};
const char = (charKey, value) => ({ kind: "characteristic", charKey, field: "total", op: "add", value });
const skill = skillKey => ({ kind: "skill", skillScope: "plain", skillKey, rank: "knows" });
const mod = (modScope, value, label, skillKey = "") => ({ kind: "testMod", modScope, modValueMode: "flat", value, label, ...(skillKey ? { skillKey } : {}) });

/** Начало диапазона → [Механика, что осталось текстом]. */
export const MECH = {
  1:  [[skill("sleightOfHand"), skill("acrobatics")], "+3 к A за каждый из двух навыков, который уже был до мутации — ставит МИ"],
  16: [[], "−1d5 T и +1d5 A навсегда — бросает и вписывает МИ"],
  31: [[], "косметическая мутация"],
  46: [[trait("darkSight")], ""],
  56: [[char("s", -10)], "SPD вдвое — учитывает МИ"],
  61: [[{ kind: "wounds", woundsValue: "5" }, trait("sturdy")], "запрет Бега — учитывает МИ"],
  66: [[char("fel", -5)], "полная SPD в жидкости без теста Athletics — учитывает МИ"],
  71: [[trait("fear", 1)], ""],
  76: [[trait("natural", 1, "Когти")], ""],
  81: [[trait("natural", 1, "Укус")], "−1d5 F навсегда — бросает и вписывает МИ"],
  86: [[trait("unnatA2")], ""],
  91: [[trait("regen", 2)], ""],
  96: [[mod("social", -10, "Пугающая аура: дружелюбное взаимодействие"), mod("skill", 10, "Пугающая аура: запугивание", "intimidate")], "+10 к прочим тестам вселения страха — ставит МИ"]
};

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const text = html => String(html ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** Строки Таблицы Мутаций навигаторов: диапазон, название, текст. */
export function readMutations(book) {
  const page = book.entries.find(e => e.name.startsWith("Глава X:")).pages.find(p => p.name === "Мутации навигаторов");
  return [...page.html.matchAll(/<tr><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><\/tr>/g)].map(m => {
    const roll = text(m[1]).replace(/-/g, "–");
    const body = text(m[2]);
    const i = body.indexOf(":");
    return { roll, start: Number(roll.split("–")[0]), name: body.slice(0, i).trim(), benefit: cap(body.slice(i + 1).trim()) };
  }).filter(r => r.start);
}

const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const newId = () => [...randomBytes(16)].map(b => abc[b % abc.length]).join("");

/** Механика строки: одна группа И, id записей стабильны по строке. */
export function mechanicsOf(row) {
  const [entries] = MECH[row.start];
  return entries.length ? [{ id: `navMut${row.start}`, operator: "AND",
    entries: entries.map((e, k) => ({ id: `navMut${row.start}-${k}`, ...e })) }] : [];
}

export function mutationSystem(row, prev = {}) {
  const rest = MECH[row.start][1];
  return { ...prev, benefit: row.benefit, roll: row.roll, source: "Таблица Мутаций навигаторов", bookSource: keepPage(SOURCE, prev.bookSource),
    notes: !rest ? "" : MECH[row.start][0].length ? `Механика — по книге; руками: ${rest}.` : `Не смоделировано: ${rest}.` };
}

export const readPack = () => fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "_Folder.json")
  .map(f => ({ file: path.join(DIR, f), doc: JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) })) : [];

const STATS = { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null };

function main() {
  const rows = readMutations(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));
  if (!DRY && !fs.existsSync(DIR)) {
    fs.mkdirSync(DIR);
    const _id = newId();
    fs.writeFileSync(path.join(DIR, "_Folder.json"), JSON.stringify({ name: "Мутации навигаторов", type: "Item", folder: null, sorting: "m",
      _id, description: "", sort: 0, color: null, flags: {}, _stats: STATS, _key: `!folders!${_id}` }, null, 2) + "\n");
  }
  const folder = fs.existsSync(DIR) ? JSON.parse(fs.readFileSync(path.join(DIR, "_Folder.json"), "utf8"))._id : "";
  const pack = readPack();
  let changed = 0, created = 0;
  for (const row of rows) {
    const hit = pack.find(e => e.doc.name === row.name);
    const base = hit?.doc ?? (() => {
      const _id = newId();
      return { name: row.name, type: "mutation", img: "systems/warhammer-dbc/assets/item-icons/mutation.svg", folder, system: {},
        _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: STATS, _key: `!items!${_id}` };
    })();
    const doc = { ...base, system: mutationSystem(row, base.system),
      flags: { ...base.flags, "warhammer-dbc": { ...base.flags?.["warhammer-dbc"], mechanics: mechanicsOf(row) } } };
    if (JSON.stringify(doc) === JSON.stringify(base)) continue;
    hit ? changed++ : created++;
    if (!DRY) fs.writeFileSync(hit?.file ?? path.join(DIR, packFileName(row.name, doc._id)), JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`${DRY ? "[--dry] " : ""}мутаций в книге: ${rows.length}; обновлено ${changed}, новых ${created}`);
}

if (process.argv[1]?.endsWith("void-navigator-mutations-from-book.mjs")) main();
