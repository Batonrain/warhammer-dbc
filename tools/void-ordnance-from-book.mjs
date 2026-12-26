// tools/void-ordnance-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снаряды нова-орудия, торпедные боеголовки и системы наведения Книги
//  Пустоты v4 (гл. XIII «Снаряжение») → грузы (cargo) в
//  packs-src/ship-components/Снаряжение. Строки таблицы и описания идут в
//  книге в одном порядке и сшиваются по номеру; прежние предметы находятся
//  по _id из MATCH (имена в v4 сменились), их _id не меняется.
//
//  Запуск: node tools/void-ordnance-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const GEAR = path.join(ROOT, "packs-src/ship-components/Снаряжение");
const DRY = process.argv.includes("--dry");

/** Английское имя из книги → _id прежнего предмета пака. */
export const MATCH = {
  "High-Explosive Shell": "1tAh950Qk5iS3Im9",
  "Plasma Warhead": "pAUtpis4BICnPm4b", "Boarding Torpedo": "q6d4zZ9ozgzKhSwt", "Melta Torpedo": "4wsZbvknVEHOvUCV",
  "Virus Torpedo": "OFT6o82dgaMxXYnd", "Vortex Torpedo": "Qj4fKmYuVvyZ0qdm", "Atomic Warhead": "ezCQr5KLqcG6B4hs",
  "Drukhari Leech Torpedo": "K6N8zy4jnxIOKr27", "Eldar Sonic Torpedo": "aXweqA8NO00jG8F7", "Breacher Warhead": "rIKiZFqaXdwdVbVD",
  "Standard Guidance System": "mpuY3rywTwwbxNv2", "Seeking": "KFPVftPAZLwwmKXN", "Short-Burn": "NwGkrHYWf8V0mYOH", "Guided Torpedo": "DAoMxv5jqvvmJxOP"
};

const SECTIONS = [
  { page: "Снаряды нова-орудия", table: "Таблица Снарядов нова-орудия", until: null, dir: "Корабельное", cargoType: "ammo",
    stats: c => [`Урон ${c[2]}`, c[1], `Штук за Успех: ${c[4]}`], rarity: c => c[3] },
  { page: "Торпеды", table: "Таблица Боеголовок", until: "Система наведения", dir: "Боеголовки", cargoType: "ammo",
    stats: c => [`SPD ${c[2]}`, `Урон ${c[3]}`, `Крит ${c[4]}`, `RNG ${c[5]} ПЕ`, c[1]], rarity: c => c[6] },
  { page: "Торпеды", table: "Таблица Систем наведения", until: null, dir: "Системы_наведения", cargoType: "equipment",
    stats: c => [`Рейтинг торпеды ${c[1]}`], rarity: c => c[2] }
];

const strip = h => String(h ?? "").replace(/<img[^>]*>/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** Строки трёх таблиц со своими описаниями. */
export function readOrdnance(book) {
  const ch = book.entries.find(e => e.name.startsWith("Глава XIII"));
  return SECTIONS.map(sec => {
    const html = ch.pages.find(p => p.name === sec.page).html;
    const start = html.indexOf(sec.table);
    const tEnd = html.indexOf("</table>", start);
    const rows = [...html.slice(start, tEnd).matchAll(/<tr>((?:<td>[\s\S]*?<\/td>)+)<\/tr>/g)]
      .map(m => [...m[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map(x => strip(x[1]).replace(/(\d)d(\d+) \+(\d)/g, "$1d$2+$3")));
    let body = html.slice(tEnd);
    if (sec.until) body = body.slice(0, body.indexOf(`<h4>${sec.until}`));
    const items = body.split(/<h[45]>(?=R:)/).slice(1).map(part => {
      const [head, ...rest] = part.split(/<\/h[45]>/);
      const [en, ru] = strip(head).replace(/^R:\S+\s*\|\s*/, "").split("/");
      const paras = [...rest.join("").matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1].replace(/<img[^>]*>/g, "").trim()).filter(Boolean);
      return { en: en.trim(), ru: ru.trim(), paras };
    });
    if (rows.length !== items.length) throw new Error(`${sec.table}: строк ${rows.length}, описаний ${items.length}`);
    return { sec, list: items.map((it, i) => ({ ...it, cells: rows[i] })) };
  });
}

/** Имя предмета: как в книге; у систем наведения — «Guidance System: … / Система наведения: …», как было в паке. */
export const nameOf = (sec, it) => sec.dir !== "Системы_наведения" ? `${it.en} / ${it.ru}`
  : `Guidance System: ${it.en.replace(/ (Guidance System|Torpedo)$/, "")} / Система наведения: ${it.ru.replace(/ (система наведения|торпеда)$/, "")}`;

export const sourceOf = sec => `DoomBC — Книга Пустоты, Глава XIII: Снаряжение, «${sec.page}»`;

/** system груза по строке книги поверх прежнего. */
export function cargoSystem(sec, it, prev = {}) {
  const r = Number(sec.rarity(it.cells));
  const stats = sec.stats(it.cells).filter(s => s && !/^(Урон|Крит|SPD|RNG) (—|Особое)/.test(s)).join(" · ");
  return { cargoType: sec.cargoType, lc: 1, quantity: 1, quality: "common", baseRarity: "", ...prev,
    rarity: Number.isFinite(r) ? r : (prev.rarity ?? 0),
    description: `<p><strong>${stats}</strong></p>` + it.paras.map(p => `<p>${p}</p>`).join(""), bookSource: keepPage(sourceOf(sec), prev.bookSource) };
}

const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const newId = () => [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
export const readDir = dir => fs.readdirSync(path.join(GEAR, dir)).filter(f => f.endsWith(".json") && f !== "_Folder.json")
  .map(f => ({ file: path.join(GEAR, dir, f), doc: JSON.parse(fs.readFileSync(path.join(GEAR, dir, f), "utf8")) }));
const STATS = { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null };

function main() {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  let updated = 0, created = 0;
  for (const { sec, list } of readOrdnance(book)) {
    const pack = readDir(sec.dir);
    const folder = JSON.parse(fs.readFileSync(path.join(GEAR, sec.dir, "_Folder.json"), "utf8"))._id;
    for (const it of list) {
      const name = nameOf(sec, it);
      const hit = pack.find(e => e.doc._id === MATCH[it.en] || e.doc.name === name);
      const base = hit?.doc ?? (() => { const _id = newId(); return { name, type: "cargo", img: "systems/warhammer-dbc/assets/item-icons/cargo.svg",
        folder, system: {}, _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: STATS, _key: `!items!${_id}` }; })();
      const doc = { ...base, name, system: cargoSystem(sec, it, base.system) };
      if (JSON.stringify(doc) === JSON.stringify(base)) continue;
      hit ? updated++ : created++;
      if (DRY) continue;
      const file = path.join(GEAR, sec.dir, packFileName(name, doc._id));
      if (hit && hit.file !== file) fs.rmSync(hit.file);
      fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
    }
  }
  console.log(`${DRY ? "[--dry] " : ""}обновлено ${updated}, новых ${created}`);
}

if (process.argv[1]?.endsWith("void-ordnance-from-book.mjs")) main();
