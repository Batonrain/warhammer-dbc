// tools/void-hulls-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Корпуса кораблей (packs-src/ship-components/Корпуса) по классовым таблицам
//  Книги Пустоты v4 (packs-src/books/void.json, глава III).
//
//  Числа (SPD, HDW, MN, DT, HI, ARM, TR, SPC, SP, WC, T, R) и Свойства каждого
//  корпуса берутся из таблицы его класса. Существующий документ находится по
//  русскому названию в своём каталоге (с учётом переименований v4), его _id не
//  меняется; корпуса, которых в паке нет, заводятся новыми документами.
//  Свойство, которого нет в реестре (module/constants/ship-properties.mjs),
//  остаётся только текстом в «Аспектах» — после пополнения реестра повторный
//  прогон превратит его в чип.
//
//  Повторный прогон безопасен: второй раз ничего не меняет.
//
//    node tools/void-hulls-from-book.mjs --dry   — только отчёт
//    node tools/void-hulls-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";
import { SHIP_PROPERTIES } from "../module/constants/ship-properties.mjs";
import { armourSideKey } from "../module/constants/ship.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const HULLS = path.join(ROOT, "packs-src/ship-components/Корпуса");
const DRY = process.argv.includes("--dry");

export const HULL_HEAD = ["Класс", "SPD", "HDW", "MN", "DT", "HI", "ARM", "TR", "SPC", "SP", "WC", "T", "Свойства", "R"];

/** Раздел книги → каталог пака. */
export const CLASS_DIRS = {
  "Транспорты": "Транспорты",
  "Рейдеры": "Рейдеры",
  "Фрегаты": "Фрегаты",
  "Лёгкие крейсеры": "Л_гкие_крейсеры",
  "Крейсеры": "Крейсеры",
  "Линейные крейсеры": "Линейные_крейсеры",
  "Гранд-крейсеры": "Гранд_крейсеры",
  "Линкоры": "Линкоры"
};

/** Переименования v4: «класс|название в v4» → русское название в паке. */
export const RENAMED = {
  "Транспорты|Бахмайер": "Джон Бахмейер",
  "Рейдеры|Безбожник": "Язычник",
  "Рейдеры|Погром": "Опустошение",
  "Крейсеры|Соколиная охота": "Полет Ястреба",
  "Крейсеры|Предприимчивость": "Смелость",
  "Линкоры|Боевая баржа": "Боевая баржа астартес",
  "Крейсеры|Ударный крейсер": "Ударный крейсер астартес",
  "Линейные крейсеры|Одиссея": "Одиссей"
};
/** Перенесённые в другой класс: «класс|название» → каталог, где корпус лежит сейчас. */
export const MOVED = { "Линкоры|Аннигилятор": "Гранд-крейсеры" };

const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]/g, "");

/** Русская половина названия документа: имя в кавычках или всё после «/». */
export const ruName = name => {
  const ru = String(name).split("/").pop().trim();
  const q = ru.match(/[«„"“]([^»“"”]+)[»“"”]/);
  return (q ? q[1] : ru).trim();
};

const num = s => {
  const v = Number(String(s ?? "").replace(/[−–]/g, "-").replace(/^\+/, "").trim());
  return Number.isFinite(v) ? v : 0;
};

// ── Свойства ────────────────────────────────────────────────────────────────
const PROP_BY_EN = new Map(Object.values(SHIP_PROPERTIES).map(p => [norm(p.en.replace(/\s*\(.*$/, "")), p]));

/** Список Свойств через запятую верхнего уровня (запятые в скобках — внутри). */
export function splitProps(text) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(text ?? "")) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(p => !/^нет$/i.test(p));
}

/**
 * Рейтинг чипа из текста скобок. «+2; мин. 0; …» — число 2 (оговорка остаётся
 * в «Аспектах» текстом). Свойство со списком значений (Пробивное, Требования к
 * расположению) — коды через запятую: «Н, К» → "prow,keel", «Void Shields» →
 * "voidShields"; неузнанная часть оставляет весь текст как есть.
 */
const optCode = (opts, part) => {
  const p = norm(part);
  // «лэнсы» — «Лэнс», «макробатареи» — «Макробатарея»: общее начало от 4 букв
  const stem = w => w.length >= 4 && p.length >= 4 && w.slice(0, 4) === p.slice(0, 4) && Math.abs(w.length - p.length) <= 2;
  return opts.find(o => { const w = norm(o.label.split(" ")[0]); return norm(o.value) === p || norm(o.label) === p || w === p || stem(w); })?.value;
};
const ratingValue = (s, opts) => {
  const t = String(s ?? "").trim().replace(/[−–]/g, "-");
  if (opts) {
    const codes = t.split(",").map(part => optCode(opts, part));
    return codes.every(Boolean) ? codes.join(",") : t;
  }
  const lead = t.match(/^([+-]?\d[\d\s]*?)\s*(?:;.*)?$/);   // «1 000» — тысяча
  return lead ? Number(lead[1].replace(/\s/g, "")) : t;
};

/** «Thrust (−3)» → { key, rating } по реестру; нет в реестре → null. */
export function parseProp(text) {
  const m = String(text).match(/^([^(]+?)\s*(?:\((.*)\))?$/);
  if (!m) return null;
  const def = PROP_BY_EN.get(norm(m[1]));
  if (!def) return null;
  const chip = { key: def.key };
  const args = m[2];
  if (args == null) return chip;
  if (def.key === "inbuild" || def.key === "limited" || !def.rating) {
    if (def.rating || def.key === "inbuild") chip.rating = args.trim();
    return chip;
  }
  const parts = def.rating2 ? args.split(/[;/]/) : [args];
  chip.rating = ratingValue(parts[0], def.ratingOptions);
  if (def.rating2 && parts[1] !== undefined) chip.rating2 = ratingValue(parts[1], def.rating2Options);
  // Armored (+2; нос) — только одна сторона брони (гл. V «Броня по сторонам»).
  const side = def.key === "armored" ? armourSideKey(args.split(";")[1]) : "";
  if (side) chip.side = side;
  return chip;
}

// ── Книга ───────────────────────────────────────────────────────────────────
/** Классовые таблицы и названия разделов корпусов из главы III. */
export function readBook(book) {
  const ch = book.entries.find(e => /^Глава III/.test(e.name));
  if (!ch) throw new Error("в Книге Пустоты нет главы III");
  const rows = [], titles = new Map(), crews = new Map();
  let cls = null;
  for (const p of ch.pages) {
    if (!p.level && CLASS_DIRS[p.name]) {
      cls = p.name;
      const cells = p.html.replace(/<[^>]+>/g, "|").split("|").map(c => c.trim()).filter(Boolean);
      const i = cells.findIndex((c, k) => HULL_HEAD.every((h, j) => cells[k + j] === h));
      if (i < 0) throw new Error(`нет таблицы корпусов в разделе «${p.name}»`);
      for (let j = i + HULL_HEAD.length; j + HULL_HEAD.length <= cells.length; j += HULL_HEAD.length) {
        const row = Object.fromEntries(HULL_HEAD.map((h, k) => [h, cells[j + k]]));
        if (!/^\d+$/.test(row.SPC)) break;
        rows.push({ cls, ...row });
      }
    } else if (cls && p.level === 2) {
      titles.set(`${cls}|${norm(ruName(p.name))}`, p.name.replace(/\s*\/\s*/, " / "));
      const crew = parsePassportCrew(p.html);
      if (crew) crews.set(`${cls}|${norm(ruName(p.name))}`, crew);
    }
  }
  return { rows, titles, crews };
}

/** «Экипаж: 20 000 (прибл.)» из паспорта корпуса → 20000 (едоки для Расхода провианта, гл. VIII). */
export function parsePassportCrew(html) {
  const m = String(html ?? "").replace(/<[^>]+>/g, " ").match(/Экипаж:\s*([\d\s]+\d)/);
  return m ? Number(m[1].replace(/\s+/g, "")) : 0;
}

// ── Пак ─────────────────────────────────────────────────────────────────────
const readDir = dir => fs.readdirSync(path.join(HULLS, dir))
  .filter(f => f.endsWith(".json") && !f.startsWith("_"))
  .map(f => ({ file: path.join(HULLS, dir, f), dir, doc: JSON.parse(fs.readFileSync(path.join(HULLS, dir, f), "utf8")) }));

const newId = () => {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
};

/** Системные поля корпуса из строки таблицы (без SP-качества и описания). */
export function hullSystem(row, prev = {}) {
  const props = splitProps(row["Свойства"]);
  return {
    ...prev,
    hullClass: row.cls,
    sp: num(row.SP),
    rarity: num(row.R),
    aspects: props.join(", "),
    shipProps: props.map(parseProp).filter(Boolean),
    hull: {
      ...(prev.hull ?? {}),
      spaceMax: num(row.SPC), turnArc: row.T, weaponCapacity: row.WC, hullIntegrity: num(row.HI),
      powerGen: prev.hull?.powerGen ?? 0,
      crew: row.crew ?? prev.hull?.crew ?? 0
    },
    chars: {
      ...(prev.chars ?? {}),
      speed: num(row.SPD), manoeuvrability: num(row.MN), detection: num(row.DT),
      voidShields: prev.chars?.voidShields ?? 0, armour: num(row.ARM), turretRating: num(row.TR), hdw: num(row.HDW)
    }
  };
}

function main() {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  const { rows, titles, crews } = readBook(book);
  // Паспорт назван полнее строки таблицы («Боевая баржа» → «Боевая баржа астартес»).
  for (const row of rows) {
    const k = `${row.cls}|${norm(row["Класс"])}`;
    const renamed = RENAMED[`${row.cls}|${row["Класс"]}`];
    row.crew = crews.get(k) || (renamed && crews.get(`${row.cls}|${norm(renamed)}`))
      || [...crews].find(([c]) => c.startsWith(k))?.[1] || 0;
  }
  const pack = Object.fromEntries(Object.values(CLASS_DIRS).map(d => [d, readDir(d)]));
  const template = pack["Транспорты"][0].doc;
  const folderId = dir => JSON.parse(fs.readFileSync(path.join(HULLS, dir, "_Folder.json"), "utf8"))._id;
  const report = { updated: 0, same: 0, created: [], renamed: [], moved: [], unknownProps: new Set() };
  const used = new Set();

  for (const row of rows) {
    const key = `${row.cls}|${row["Класс"]}`;
    // уже переименованный/перенесённый прошлым прогоном ищется под новым именем и на новом месте
    const names = [row["Класс"], RENAMED[key]].filter(Boolean).map(norm);
    const dirs = [...new Set([row.cls, MOVED[key]].filter(Boolean).map(c => CLASS_DIRS[c]))];
    const hit = dirs.flatMap(d => pack[d]).find(e => !used.has(e.doc._id) && names.includes(norm(ruName(e.doc.name))));
    for (const p of splitProps(row["Свойства"])) if (!parseProp(p)) report.unknownProps.add(p.replace(/\s*\(.*$/, ""));
    const title = titles.get(`${row.cls}|${norm(row["Класс"])}`);
    const dir = CLASS_DIRS[row.cls];

    if (hit) {
      used.add(hit.doc._id);
      const doc = structuredClone(hit.doc);
      doc.system = hullSystem(row, doc.system);
      if (RENAMED[key] && title && doc.name !== title) { report.renamed.push(`${doc.name} → ${title}`); doc.name = title; }
      if (dir !== hit.dir) { doc.folder = folderId(dir); report.moved.push(`${doc.name}: ${hit.dir} → ${dir}`); }
      const out = path.join(HULLS, dir, packFileName(doc.name, doc._id));
      const changed = JSON.stringify(doc) !== JSON.stringify(hit.doc) || out !== hit.file;
      if (!changed) { report.same++; continue; }
      report.updated++;
      if (DRY) continue;
      if (out !== hit.file) fs.unlinkSync(hit.file);
      fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
    } else {
      const _id = newId();
      const name = title ?? row["Класс"];
      const doc = {
        name, type: "shipHull", img: template.img, folder: folderId(dir),
        system: hullSystem(row, {
          ...structuredClone(template.system), quality: "common", qualityPicks: [], qualityCustom: false,
          description: "", notes: "", bookSource: `DoomBC — Книга Пустоты, Глава III: Корпуса, «${row.cls}»`
        }),
        _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {},
        _stats: template._stats, _key: `!items!${_id}`
      };
      report.created.push(`${row.cls}: ${name}`);
      if (!DRY) fs.writeFileSync(path.join(HULLS, dir, packFileName(name, _id)), JSON.stringify(doc, null, 2) + "\n");
    }
  }

  const orphans = Object.values(pack).flat().filter(e => !used.has(e.doc._id)).map(e => `${e.dir}: ${e.doc.name}`);
  console.log(`${DRY ? "[--dry] " : ""}строк в таблицах: ${rows.length}; обновлено ${report.updated}, без изменений ${report.same}, новых ${report.created.length}`);
  if (report.renamed.length) console.log("переименовано:\n  " + report.renamed.join("\n  "));
  if (report.moved.length) console.log("перенесено:\n  " + report.moved.join("\n  "));
  if (report.created.length) console.log("новые:\n  " + report.created.join("\n  "));
  if (orphans.length) console.log("В ПАКЕ, НО НЕ В КНИГЕ:\n  " + orphans.join("\n  "));
  if (report.unknownProps.size) console.log("Свойства без записи в реестре (остались текстом): " + [...report.unknownProps].sort().join(", "));
}

// запуск командой, а не импорт из теста
if (process.argv[1]?.endsWith("void-hulls-from-book.mjs")) main();
