// tools/void-small-craft-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Малые суда (предметы smallCraft) по «Таблице Судов эскадрилий» Книги
//  Пустоты v4 (глава V, раздел «Суда») — в packs-src/ship-components/Малые_суда.
//
//  SR книги пишется в поле cr (так его читает лист корабля), у Многоцелевых
//  судов второе число SR — в crAlt, вид судна — первый из Multipurpose Craft.
//  Существующий документ находится по названию, _id не меняется.
//  Повторный прогон безопасен.
//
//    node tools/void-small-craft-from-book.mjs --dry   — только отчёт
//    node tools/void-small-craft-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "packs-src/ship-components/Малые_суда");
const DRY = process.argv.includes("--dry");
export const SOURCE = "DoomBC — Книга Пустоты, Глава V: Корабельные бои, «Суда»";

const KIND_WORDS = [["перехватчик", "fighter"], ["истребит", "fighter"], ["истрибил", "fighter"], ["бомбардир", "bomber"],
  ["штурмов", "assaultBoat"], ["абордаж", "assaultBoat"], ["лодк", "assaultBoat"]];
export const kindOf = s => KIND_WORDS.find(([w]) => String(s).toLowerCase().includes(w))?.[1] ?? "";

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/** Строки таблицы: { faction, name, sr, srAlt, spd, size, props }. */
export function readCraft(book) {
  const ch = book.entries.find(e => /^Глава V:/.test(e.name));
  const page = ch?.pages.find(p => p.name === "Суда");
  const table = page?.html.match(/<table>[\s\S]*?Таблица Судов эскадрилий[\s\S]*?<\/table>/)?.[0];
  if (!table) throw new Error("нет «Таблицы Судов эскадрилий» в главе V");
  const out = [];
  let faction = "";
  for (const tr of table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(m => m[1].replace(/<[^>]+>/g, "").trim());
    // строка-заголовок фракции: имя в первой ячейке, остальные пустые
    if (cells[0] && cells.slice(1).every(c => !c) && !/^Таблица/.test(cells[0])) { faction = cells[0]; continue; }
    if (cells.length !== 5 || !/^\d/.test(cells[1])) continue;
    const [name, sr, spd, size, props] = cells;
    const srm = sr.match(/^(\d+)(?:\s*\((\d+)\))?/);
    out.push({ faction, name: cap(name), sr: Number(srm[1]), srAlt: Number(srm[2] ?? 0), spd: Number(spd), size: Number(size),
      props: /^нет$/i.test(props) ? "" : props });
  }
  return out;
}

/** Системные поля предмета из строки. */
export function craftSystem(row, prev = {}) {
  const multi = row.props.match(/Multipurpose Craft \(([^;]+);/);
  return {
    ...prev,
    craftKind: kindOf(multi ? multi[1] : row.name) || "fighter",
    faction: row.faction,
    cr: row.sr,
    crAlt: row.srAlt,
    spd: row.spd,
    squadronSize: row.size,
    props: row.props,
    bookSource: keepPage(SOURCE, prev.bookSource)
  };
}

const newId = () => {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
};

function main() {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  const rows = readCraft(book);
  const stats = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/ship-components/Орудия/_Folder.json"), "utf8"))._stats;
  if (!fs.existsSync(DIR)) {
    if (DRY) { console.log("[--dry] каталога Малые_суда нет — будет создан"); }
    else {
      fs.mkdirSync(DIR);
      const _id = newId();
      fs.writeFileSync(path.join(DIR, "_Folder.json"), JSON.stringify({ name: "Малые суда", type: "Item", folder: null, sorting: "a", _id,
        description: "", sort: 0, color: null, flags: {}, _stats: stats, _key: `!folders!${_id}` }, null, 2) + "\n");
    }
  }
  const folder = fs.existsSync(DIR) ? JSON.parse(fs.readFileSync(path.join(DIR, "_Folder.json"), "utf8"))._id : null;
  const docs = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "_Folder.json")
    .map(f => ({ file: path.join(DIR, f), doc: JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) })) : [];
  const rep = { updated: 0, same: 0, created: [] };
  for (const row of rows) {
    const hit = docs.find(e => e.doc.name === row.name);
    if (hit) {
      const doc = structuredClone(hit.doc);
      doc.system = craftSystem(row, doc.system);
      if (JSON.stringify(doc) === JSON.stringify(hit.doc)) { rep.same++; continue; }
      rep.updated++;
      if (!DRY) fs.writeFileSync(hit.file, JSON.stringify(doc, null, 2) + "\n");
      continue;
    }
    const _id = newId();
    const doc = {
      name: row.name, type: "smallCraft", img: "systems/warhammer-dbc/assets/item-icons/small-craft.svg", folder,
      system: craftSystem(row, { description: "", notes: "", rarity: 0, qty: 1, state: "stored", strength: "full", turnsOut: 0, role: "independent" }),
      _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: stats, _key: `!items!${_id}`
    };
    rep.created.push(row.name);
    if (!DRY) fs.writeFileSync(path.join(DIR, packFileName(row.name, _id)), JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`${DRY ? "[--dry] " : ""}судов в таблице: ${rows.length}; обновлено ${rep.updated}, без изменений ${rep.same}, новых ${rep.created.length}`);
}

// запуск командой, а не импорт из теста
if (process.argv[1]?.endsWith("void-small-craft-from-book.mjs")) main();
