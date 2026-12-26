// tools/void-talents-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Таланты Книги Пустоты v4 (гл. XII) → packs-src/talents/Книга_Пустоты.
//  Шесть разделов-таблиц («Талант | Ур | Бог | Скл | Требования | Описание»)
//  и страница на каждый талант (полный текст). Из таблицы — уровень, бог,
//  склонности, требования и краткое «что даёт» (benefit); со страницы —
//  описание. Талант сопоставляется по английской половине имени; _id, notes,
//  Механика и прочие поля не трогаются. Нового нет в паке — создаётся в папке
//  раздела. Таланты пака, которых нет в книге, перечисляются (решение по ним
//  принимается отдельно, см. V3-3).
//
//  Запуск: node tools/void-talents-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PACK = path.join(ROOT, "packs-src/talents/Книга_Пустоты");
const DRY = process.argv.includes("--dry");

const APT = {
  WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", I: "int", P: "per", W: "wp",
  F: "fel", Inf: "inf", FC: "fieldcraft", Fin: "finesse", Def: "defence",
  Off: "offence", Gen: "general", Soc: "social", Knw: "knowledge", Tec: "tech", Psi: "psyker", Psy: "psyker"
};
const GOD = { N: "Нургл", T: "Тзинч", U: "Неделимый", K: "Кхорн", S: "Слаанеш" };

const text = html => String(html ?? "").replace(/<img[^>]*>/g, "").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const enOf = name => String(name).split("/")[0].trim().toLowerCase().replace(/[’']/g, "'");

/** Строки таблиц разделов и страницы талантов главы XII. */
export function readTalents(book) {
  const ch = book.entries.find(e => e.name.startsWith("Глава XII"));
  const pages = new Map(ch.pages.map(p => [enOf(p.name), p.html]));
  const rows = [];
  for (const sec of ch.pages.filter(p => p.html.startsWith("<h2>"))) {
    const section = text(sec.html.match(/<h2>(.*?)<\/h2>/)[1]);
    for (const tr of sec.html.split("<tr>").slice(3)) {
      const c = [...tr.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(m => text(m[1]));
      if (c.length < 6) continue;
      const page = pages.get(enOf(c[0])) ?? "";
      const title = page.match(/<h3>(.*?)<\/h3>/)?.[1] ?? c[0];
      const paras = [...page.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1])
        .filter(p => !/^<strong>(Уровень|Требования)<\/strong>/.test(p))
        .map(p => p.replace(/<img[^>]*>/g, "").trim()).filter(Boolean);
      rows.push({
        section, en: c[0], name: text(title).replace("/", " / "),
        tier: Number(c[1]) || 1, god: GOD[c[2]] ?? c[2],
        aptitudes: c[3].split(",").map(s => APT[s.trim()]).filter(Boolean),
        requirement: c[4], benefit: c[5],
        description: paras.map(p => `<p>${p}</p>`).join("")
      });
    }
  }
  return rows;
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? walk(path.join(dir, e.name))
    : e.name.endsWith(".json") && e.name !== "_Folder.json" ? [path.join(dir, e.name)] : []);
}
export const readPack = () => walk(PACK).map(file => ({ file, doc: JSON.parse(fs.readFileSync(file, "utf8")) }));

/** Честная причина для нового таланта без Механики (сторож mechanics-or-honest-notes). */
export const NOT_MODELLED = "Не смоделировано: эффект срабатывает по условию/триггеру корабельного действия (Книга Пустоты v4) — безусловный testMod исказил бы механику, применяясь всегда.";

export const sourceOf = row => `DoomBC — Книга Пустоты, Глава XII: Таланты, «${row.section}»`;

/** system таланта по строке книги поверх прежнего. */
export function talentSystem(row, prev = {}) {
  return {
    ...prev,
    tier: row.tier, god: row.god, aptitudes: row.aptitudes,
    requirement: row.requirement, benefit: row.benefit,
    description: row.description, bookSource: keepPage(sourceOf(row), prev.bookSource)
  };
}

const newId = () => {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
};

function main() {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  const rows = readTalents(book);
  const pack = readPack();
  const byEn = new Map(pack.map(e => [enOf(e.doc.name), e]));
  const folders = new Map(fs.readdirSync(PACK, { withFileTypes: true }).filter(d => d.isDirectory())
    .map(d => [JSON.parse(fs.readFileSync(path.join(PACK, d.name, "_Folder.json"), "utf8")).name.toLowerCase(), d.name]));
  const template = pack[0].doc;
  let updated = 0, same = 0;
  const created = [];
  for (const row of rows) {
    const hit = byEn.get(enOf(row.en));
    if (hit) {
      const system = talentSystem(row, hit.doc.system);
      if (JSON.stringify(system) === JSON.stringify(hit.doc.system)) { same++; continue; }
      updated++;
      if (!DRY) fs.writeFileSync(hit.file, JSON.stringify({ ...hit.doc, system }, null, 2) + "\n");
      continue;
    }
    const dir = folders.get(row.section.toLowerCase());
    if (!dir) throw new Error(`нет папки раздела «${row.section}»`);
    const folder = JSON.parse(fs.readFileSync(path.join(PACK, dir, "_Folder.json"), "utf8"))._id;
    const _id = newId();
    const blank = { description: "", notes: NOT_MODELLED, benefit: "", tier: 1, requirement: "", aptitudes: [], aptSource: "",
      aspirations: [], god: "", specialization: "", cost: 0, purchased: false, granted: false,
      effects: { charBonusStat: "", charBonusValue: 0, initMod: 0, fearRating: 0, speedMod: 0 }, bookSource: "" };
    const doc = { name: row.name, type: "talent", img: template.img, folder, system: talentSystem(row, blank),
      _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: template._stats, _key: `!items!${_id}` };
    created.push(`${row.section}: ${row.name}`);
    if (!DRY) fs.writeFileSync(path.join(PACK, dir, packFileName(row.name, _id)), JSON.stringify(doc, null, 2) + "\n");
  }
  const inBook = new Set(rows.map(r => enOf(r.en)));
  const orphans = pack.filter(e => !inBook.has(enOf(e.doc.name))).map(e => e.doc.name);
  console.log(`${DRY ? "[--dry] " : ""}талантов в книге: ${rows.length}; обновлено ${updated}, без изменений ${same}, новых ${created.length}`);
  if (created.length) console.log("НОВЫЕ:\n  " + created.join("\n  "));
  if (orphans.length) console.log("В ПАКЕ, НО НЕ В КНИГЕ:\n  " + orphans.join("\n  "));
}

if (process.argv[1]?.endsWith("void-talents-from-book.mjs")) main();
