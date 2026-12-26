// tools/void-navigator-powers-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Силы навигатора Книги Пустоты v4 (гл. X) → предметы navigatorPower в
//  packs-src/psychic-powers/СИЛЫ_НАВИГАТОРА (ответ Сергея 5Б: отдельный вид
//  предметов, не ветка психосил). Со страницы силы — стоимость, требования,
//  действие, поддержание, тест, дальность, вид и полный текст; из Таблицы Сил
//  навигаторов — краткий эффект при Успехе. Сила ищется по имени, _id и
//  прочие поля (Механика, notes) не трогаются.
//
//  Запуск: node tools/void-navigator-powers-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "packs-src/psychic-powers/СИЛЫ_НАВИГАТОРА");
const DRY = process.argv.includes("--dry");

const text = html => String(html ?? "").replace(/<img[^>]*>/g, "").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/\s+/g, " ").replace(/\s*\.\s*b\s*\./g, ".b.").trim();
const ACTION = { "полудействие": "half", "полное действие": "full", "свободное": "free", "реакция": "reaction", "длительное действие": "extended" };
const CHAR = { W: "wp", P: "per", I: "int", F: "fel", T: "t", A: "ag", S: "s" };

/** «W −10», «P +0/−10/−30», «W +0 vs W +0», «Psyniscience(P) −10» → характеристика, модификатор, встречный. */
export function parseTest(s) {
  const t = text(s).replace(/[−–]/g, "-");
  const m = t.match(/^(?:[A-Za-z-]+\s*\(\s*)?([WPIFTAS])\s*\)?\s*([+-]\d+)/);
  return { testChar: CHAR[m?.[1]] ?? "wp", testMod: Number(m?.[2]) || 0, opposed: /\bvs\b/.test(t) };
}

/** Силы главы X: строки Таблицы Сил навигаторов и страницы сил по порядку. */
export function readPowers(book) {
  const ch = book.entries.find(e => e.name.startsWith("Глава X:"));
  const i = ch.pages.findIndex(p => p.name === "Силы навигаторов");
  const table = new Map([...ch.pages[i].html.matchAll(/<tr><td>([\s\S]*?)<\/td><td>[\s\S]*?<\/td><td>[\s\S]*?<\/td><td>([\s\S]*?)<\/td><\/tr>/g)]
    .map(m => [text(m[1]).toLowerCase(), text(m[2])]));
  return ch.pages.slice(i + 1).map(p => {
    const t = text(p.html);
    const g = re => (t.match(re)?.[1] ?? "").trim();
    const [en, ru] = p.name.split("/");
    const sustain = g(/Поддержание\s*:\s*(.*?)\s+Тест/);
    const paras = [...p.html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1].replace(/<img[^>]*>/g, "").trim())
      .filter(x => x && !/^\d+ xp|^<strong>(Действие|Тест|Тип)<\/strong>/.test(x));
    return {
      en: en.trim(), name: `${en.trim()} / ${ru.trim()}`,
      xpCost: Number(g(/(\d+) xp/)) || 0,
      requirement: g(/Требования\s*:\s*(.*?)\s+Действие/),
      action: ACTION[g(/Действие\s*:\s*(.*?)\s+Поддержание/).toLowerCase()] ?? "extended",
      sustainable: sustain.toLowerCase() !== "нет",
      ...parseTest(g(/Тест\s*:\s*(.*?)\s+Дальность/)),
      range: g(/Дальность\s*:?\s*(.*?)\s+Тип/),
      powerKind: g(/Тип\s*:\s*([А-яЁё]+(?:,\s*[А-яЁё]+)*)/),
      effect: table.get(ru.trim().toLowerCase()) ?? "",
      description: paras.map(x => `<p>${x}</p>`).join(""),
      sustainNote: sustain
    };
  });
}

/** Урон атакующих сил (кнопка урона в карточке применения) и что осталось руками. */
export const ATTACK = {
  "The Lidless Stare": { damage: "1d10+W.b", damageType: "energy", penetration: 0,
    notes: "Урон бросается кнопкой в карточке. Руками: свойства Warp Weapon, Tainted, Concussive (1); навигатор получает 1 уровень Усталости за применение (2 — при 2+ Провалах); не действует на неприкасаемых, неживых и демонов." },
  "Warp Unbound": { damage: "1d10+W.b", damageType: "energy", penetration: 0,
    notes: "Урон бросается кнопкой в карточке. Руками: свойство Warp Weapon; цель не применяет психосилы в Безопасном режиме до конца следующего Раунда и ещё Раунд за каждый Успех навигатора." }
};

export const SOURCE = "DoomBC — Книга Пустоты, Глава X: Навигаторы, «Силы навигаторов»";

/** system силы по строке книги поверх прежнего. */
export function powerSystem(row, prev = {}) {
  const { sustainNote, ...rest } = row;
  const fields = Object.fromEntries(Object.entries(rest).filter(([k]) => k !== "en" && k !== "name"));
  const free = sustainNote.toLowerCase() === "свободное"
    ? "<p><em>Поддержание «Свободное»: можно поддерживать, применяя другие Силы навигатора.</em></p>" : "";
  return { ...prev, ...fields, ...(ATTACK[row.en] ?? {}), description: fields.description + free, bookSource: keepPage(SOURCE, prev.bookSource) };
}

const newId = () => {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
};

export const readPack = () => fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "_Folder.json")
  .map(f => ({ file: path.join(DIR, f), doc: JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) })) : [];

function main() {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  const rows = readPowers(book);
  if (!DRY && !fs.existsSync(DIR)) {
    fs.mkdirSync(DIR);
    const _id = newId();
    fs.writeFileSync(path.join(DIR, "_Folder.json"), JSON.stringify({ name: "СИЛЫ НАВИГАТОРА", type: "Item", folder: null, sorting: "a",
      _id, description: "", sort: 0, color: null, flags: {}, _stats: { compendiumSource: null, duplicateSource: null, exportSource: null,
        coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null }, _key: `!folders!${_id}` }, null, 2) + "\n");
  }
  const folder = DRY && !fs.existsSync(DIR) ? "" : JSON.parse(fs.readFileSync(path.join(DIR, "_Folder.json"), "utf8"))._id;
  const pack = readPack();
  let updated = 0, same = 0, created = 0;
  for (const row of rows) {
    const hit = pack.find(e => e.doc.name.split(" / ")[0] === row.en);
    if (hit) {
      const system = powerSystem(row, hit.doc.system);
      if (JSON.stringify(system) === JSON.stringify(hit.doc.system)) { same++; continue; }
      updated++;
      if (!DRY) fs.writeFileSync(hit.file, JSON.stringify({ ...hit.doc, system }, null, 2) + "\n");
      continue;
    }
    created++;
    const _id = newId();
    const blank = { notes: "", isSustained: false, sustainedDegree: null, damage: "", damageType: "energy", penetration: 0 };
    const doc = { name: row.name, type: "navigatorPower", img: "systems/warhammer-dbc/assets/item-icons/navigatorpower.svg", folder,
      system: powerSystem(row, blank), _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {},
      _stats: { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc",
        systemVersion: "0.1.0", lastModifiedBy: null }, _key: `!items!${_id}` };
    if (!DRY) fs.writeFileSync(path.join(DIR, packFileName(row.name, _id)), JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`${DRY ? "[--dry] " : ""}сил в книге: ${rows.length}; обновлено ${updated}, без изменений ${same}, новых ${created}`);
}

if (process.argv[1]?.endsWith("void-navigator-powers-from-book.mjs")) main();
