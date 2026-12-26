// tools/void-nodes-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Узлы кораблей (packs-src/ship-components, кроме Корпусов и Снаряжения) по
//  таблицам Книги Пустоты v4 (packs-src/books/void.json, глава IV).
//
//  Каждая строка таблицы — один узел: P, SPC, SP, R, Корпуса, Свойства, а у
//  щитов VS, у авгуров DT, у орудий S/Dmg/Crit/RNG. Существующий документ
//  ищется по английскому имени (с учётом переименований v4, ALIASES) или по
//  русскому из заголовка описания; у узлов-вариантов одного имени — по
//  совпадению списка корпусов. _id не меняется. Узлы, которых в паке нет,
//  заводятся новыми документами. Свойство вне реестра остаётся текстом в
//  «Аспектах»; чипы, которых нет в строке, снимаются — кроме узлов с «Особое»
//  (особое правило могло быть записано чипом вручную).
//
//  Повторный прогон безопасен: второй раз ничего не меняет.
//
//    node tools/void-nodes-from-book.mjs --dry   — только отчёт
//    node tools/void-nodes-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";
import { splitProps, parseProp } from "./void-hulls-from-book.mjs";
import { NOVA_GUN_ROOM } from "../module/rules/ship-ammo.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PACK = path.join(ROOT, "packs-src/ship-components");
const DRY = process.argv.includes("--dry");

/** Подпись таблицы → каталог пака, вид узла, тип орудия. */
export const SECTIONS = {
  "Таблица Плазменных двигателей":       { dir: "Плазменные_двигатели", kind: "drive" },
  "Таблица Варп-двигателей":             { dir: "Варп_двигатели", kind: "warp" },
  "Таблица Пустотных щитов":             { dir: "Пустотные_щиты", kind: "voidShield" },
  "Таблица Полей Геллера":               { dir: "Поля_Геллера", kind: "gellar" },
  "Таблица Систем жизнеобеспечения":     { dir: "Жизнеобеспечение", kind: "lifeSustainer" },
  "Таблица Жилых отсеков":               { dir: "Жилые_отсеки", kind: "quarters" },
  "Таблица Мостиков":                    { dir: "Мостики", kind: "bridge" },
  "Таблица Оккулумов навигатора":        { dir: "Оккулумы", kind: "occulum" },
  "Таблица Астропатических узлов":       { dir: "Астропатические_узлы", kind: "astropathic" },
  "Таблица Комплексов авгуров":          { dir: "Ауспики_и_авгуры", kind: "augur" },
  "Таблица Макроорудий":                 { dir: "Орудия/Макро", kind: "weapon", wType: "macrobattery" },
  "Таблица Плазменных макробатарей":     { dir: "Орудия/Плазменные", kind: "weapon", wType: "macrobattery" },
  "Таблица Энергетических макробатарей": { dir: "Орудия/Энергетические", kind: "weapon", wType: "macrobattery" },
  "Таблица Ракетных батарей":            { dir: "Орудия/Ракетные", kind: "weapon", wType: "macrobattery" },
  "Таблица Экзотических макробатарей":   { dir: "Орудия/Экзотические", kind: "weapon", wType: "macrobattery" },
  "Таблица Лэнсов":                      { dir: "Орудия/Лэнсы", kind: "weapon", wType: "lance" },
  "Таблица Нова-орудий":                 { dir: "Орудия/Нова", kind: "weapon", wType: "nova" },
  "Таблица Торпедных аппаратов":         { dir: "Орудия/Торпеды", kind: "weapon", wType: "torpedo" },
  "Таблица Ангарных отсеков":            { dir: "Дополнительные/Ангарные_отсеки", kind: "weapon", wType: "bay" },
  "Таблица Грузовых отсеков":            { dir: "Дополнительные/Грузовые_отсеки", kind: "hold" },
  "Таблица Пассажирских отсеков":        { dir: "Дополнительные/Пассажирские_отсеки", kind: "hold" },
  "Таблица Припасов и провизии":         { dir: "Дополнительные/Припасы_и_провизия", kind: "supplemental" },
  "Таблица Улучшений манёвренности":     { dir: "Дополнительные/Ман_вренность", kind: "supplemental" },
  "Таблица Улучшений прочности":         { dir: "Дополнительные/Крепость", kind: "supplemental" },
  "Таблица Оборонных мер":               { dir: "Дополнительные/Оборонные_меры", kind: "supplemental" },
  "Таблица Ликвидации повреждений":      { dir: "Дополнительные/Ликвидация_повреждений", kind: "supplemental" },
  "Таблица Улучшений вооружения":        { dir: "Дополнительные/Вооружение", kind: "supplemental" },
  "Таблица Экипажа и украшений":         { dir: "Дополнительные/Экипаж_и_украшения", kind: "supplemental" },
  "Таблица Узлов веры":                  { dir: "Дополнительные/Вера", kind: "supplemental" },
  "Таблица Узлов схоластики":            { dir: "Дополнительные/Схоластика", kind: "supplemental" },
  "Таблица Узлов медики":                { dir: "Дополнительные/Медика", kind: "supplemental" },
  "Таблица Энергии и сканеров":          { dir: "Дополнительные/Энергия_и_сканеры", kind: "supplemental" },
  "Таблица Узлов незаметности":          { dir: "Дополнительные/Незаметность", kind: "supplemental" },
  "Таблица Варп-узлов":                  { dir: "Дополнительные/Варп", kind: "supplemental" },
  "Таблица Ресурсов и промышленности":   { dir: "Дополнительные/Ресурсы_и_промышленность", kind: "supplemental" },
  "Таблица Прочих узлов":                { dir: "Дополнительные/Другое", kind: "supplemental" }
};
/** Орудия, не тратящие боезапас (гл. VIII, Таблица Боезапаса): их питает двигатель. */
export const NO_AMMO = new Set(["Necron Lightning Arc", "Dark Cannon", "Necron Star Pulse Generator", "Shard Cannon Battery", "Grapple Cannon"]);
/** Необходимые узлы (гл. IV, «Необходимые»). */
const ESSENTIAL = new Set(["drive", "warp", "voidShield", "gellar", "lifeSustainer", "quarters", "bridge", "augur"]);

/** Переименования v4, которые не ловит сравнение слов: имя в книге → английское имя в паке. */
export const ALIASES = {
  "Miloslav H-616.b Warp Engine": "Miloslav Sh-616.6",
  "Hecutor-Pattern Plasma Broadside": "Hecate Broadside Battery",
  "Hecutor-Pattern Plasma Battery": "Hecate Plasma Battery",
  "Stryxis Ghost-light Macroweapon Battery": "Strixis Ghostlight Macrocannons",
  "Stryxis Ghost-light Macroweapon Broadside": "Strixis Ghostlight Broadside Macrocannons",
  "Turbo-laser Destructor Battery": "Turbolaser Destroyers",
  "Grapple Cannon": "Harpoon Guns",
  "Disruption Macrocannon Broadside": "Broadside Destabilising Macrobatteries",
  "Las-Burner": "Laz-Cutters",
  "Cogitator Interlink": "Cogitator Chain-Link",
  "Multiple Oscillating Void Shield Array": "Vibrating Void Shield Array"
};

// ── Имена ───────────────────────────────────────────────────────────────────
// Пак заводился по старой редакции: имена расходятся написанием (Jovian/Jupiter,
// Auger/Augur, M-100/Mark-100), порядком слов и опечатками распознавания.
// Поэтому сравниваются наборы слов, а не строки.
const SYN = { jovian: "jupiter", cypra: "kypra", mezia: "mezoa", saturnine: "saturn", energos: "energo",
  armour: "armor", armoured: "armored", auger: "augur", gellar: "geller", mark: "m", strixis: "stryxis",
  модели: "", модель: "", образца: "", схема: "", класса: "", системы: "", мезоя: "мезоа", гелера: "геллера" };
const STOP = new Set(["pattern", "class", "drive", "engine", "the", "of", "a", "an", "s", ""]);
const tokens = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/\(.*?\)/g, " ").replace(/[«»"“”'’]/g, "")
  .replace(/([a-zа-я])(\d)|(\d)([a-zа-я])/g, "$1$3 $2$4")
  .split(/[^a-zа-я0-9]+/).map(w => SYN[w] ?? w).filter(w => !STOP.has(w))
  // грубая основа слова: «отсеки/отсек», «bays/bay»
  .map(w => /^[а-я]{6,}$/.test(w) ? w.slice(0, 5) : /^[a-z]{4,}s$/.test(w) ? w.slice(0, -1) : w);
export const enKey = s => tokens(s).join("");
const enHalf = name => String(name).split(" / ")[0];
const ruHalf = name => String(name).includes(" / ") ? String(name).split(" / ").slice(1).join(" / ") : "";

/** Похожесть имён 0…1: доля общих слов от меньшего набора; разные номера — 0. */
export function nameSim(a, b) {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  const nums = S => [...S].filter(w => /^\d+$/.test(w));
  const na = nums(A), nb = nums(B);
  if (na.length && nb.length && !na.every(n => B.has(n)) && !nb.every(n => A.has(n))) return 0;
  const common = [...A].filter(w => B.has(w)).length;
  return common / Math.min(A.size, B.size) * (0.8 + 0.2 * common / Math.max(A.size, B.size));
}

// ── Корпуса ─────────────────────────────────────────────────────────────────
const CLASSES = [["транспорт", "T"], ["рейдер", "R"], ["фрегат", "F"], ["лёгк", "LC"], ["легк", "LC"], ["линейн", "BC"],
  ["тяжёл", "BC"], ["тяжел", "BC"], ["гранд", "GC"], ["линкор", "B"]];
export function hullSet(text) {
  const t = String(text ?? "").toLowerCase();
  if (/все/.test(t)) return new Set(["T", "R", "F", "LC", "C", "BC", "GC", "B"]);
  const out = new Set();
  for (const part of t.split(/[,/]/)) {
    const p = part.trim();
    if (!p) continue;
    const hit = CLASSES.find(([w]) => p.includes(w));
    if (hit) out.add(hit[1]);
    else if (p.includes("крейсер")) out.add("C");
  }
  return out;
}
const overlap = (a, b) => {
  const i = [...a].filter(x => b.has(x)).length;
  return i / Math.max(1, new Set([...a, ...b]).size);
};

// ── Числа ───────────────────────────────────────────────────────────────────
const clean = s => String(s ?? "").replace(/[−–]/g, "-").trim();
const num = s => {
  const v = Number(clean(s).replace(/^\+/, "").replace(/\s/g, ""));
  return Number.isFinite(v) ? v : 0;
};
/** P строки → power узла: >0 тратит, <0 вырабатывает. «+N» в таблице — выработка, у двигателей P.Gen. */
export const powerOf = (row, kind) => {
  if (kind === "drive") return -num(row["P.Gen"]);
  const p = clean(row.P);
  return p.startsWith("+") ? -num(p) : num(p);
};
const dmgOf = s => /^[—-]?$/.test(clean(s)) ? "" : clean(s).replace(/\s+/g, "");

// ── Книга ───────────────────────────────────────────────────────────────────
const cellsOf = tr => [...tr.matchAll(/<t([hd])([^>]*)>([\s\S]*?)<\/t[hd]>/g)].map(m => ({
  th: m[1] === "h", span: Number(m[2].match(/rowspan="(\d+)"/)?.[1] ?? 1),
  text: m[3].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim()
}));

/** Строки таблицы с развёрнутыми rowspan: ячейка-«шапка» повторяется в строках ниже. */
function unspan(trs, width) {
  const carry = new Array(width).fill(null);   // {cell, left}
  return trs.map(tr => {
    const out = [];
    let k = 0;
    for (let col = 0; col < width; col++) {
      if (carry[col]?.left > 0) { out.push(carry[col].cell); carry[col].left--; continue; }
      const cell = tr[k++];
      if (!cell) break;
      out.push(cell);
      if (cell.span > 1) carry[col] = { cell, left: cell.span - 1 };
    }
    return out;
  });
}

/** Строки всех таблиц главы IV и описания узлов «EN/RU» из заголовков h4. */
export function readNodes(book) {
  const ch = book.entries.find(e => /^Глава IV/.test(e.name));
  if (!ch) throw new Error("в Книге Пустоты нет главы IV");
  const rows = [], descs = new Map();
  for (const p of ch.pages) {
    for (const t of p.html.matchAll(/<table>([\s\S]*?)<\/table>/g)) {
      const trs = [...t[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m => cellsOf(m[1]));
      const caption = trs[0]?.find(c => c.text)?.text;
      const sec = SECTIONS[caption];
      if (!sec) continue;
      // пустая угловая ячейка (таблица торпед) — не столбец
      const head = trs[1].map(c => c.text).filter(Boolean);
      let prev = null;
      for (const tr of unspan(trs.slice(2), head.length)) {
        if (tr.every(c => c.th)) continue;
        let row;
        if (tr.length === head.length) {
          row = Object.fromEntries(head.map((h, i) => [i === 0 ? "name" : h, tr[i].text]));
        } else if (prev && tr.length >= 2 && hullSet(tr[0].text).size) {
          // при переносе потерялся rowspan: «Корпуса | P …» — вариант предыдущей строки
          // (Skullhammer для Гранд-крейсеров и Линкоров, P 5 вместо 3)
          row = { ...prev, "Корпуса": tr[0].text };
          const after = head.slice(head.indexOf("Свойства") + 1);
          tr.slice(1).forEach((c, i) => { row[after[i]] = c.text; });
        } else continue;
        prev = row;
        rows.push({ ...row, caption, page: p.name, ...sec });
      }
    }
    // описание узла — заголовок «EN/RU» (h4, у орудий h5) и абзацы до следующего заголовка
    for (const m of p.html.matchAll(/<h([45])>([\s\S]*?)<\/h\1>([\s\S]*?)(?=<h[345]>|<table>|$)/g)) {
      const head = m[2].replace(/<[^>]+>/g, "").trim();
      if (!head.includes("/")) continue;
      const [en, ...rest] = head.split("/").map(s => s.trim());
      if (!descs.has(enKey(en))) descs.set(enKey(en), { en, ru: rest.join("/"), html: m[3].trim() });
    }
  }
  return { rows, descs };
}

// ── Пак ─────────────────────────────────────────────────────────────────────
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return /^(Корпуса|Снаряжение)$/.test(e.name) ? [] : walk(p);
    return e.name.endsWith(".json") && e.name !== "_Folder.json" ? [p] : [];
  });
}
export const readPack = () => walk(PACK).map(file => ({
  file, dir: path.relative(PACK, path.dirname(file)).replaceAll("\\", "/"),
  doc: JSON.parse(fs.readFileSync(file, "utf8"))
}));

/**
 * Соответствие строк книги документам пака: имя (EN с переименованиями или
 * RU описания) и, у вариантов одного имени, наибольшее совпадение корпусов.
 * Возвращает Map(индекс строки → запись пака).
 */
export const MIN_SIM = 0.6;
export function matchRows(rows, pack, descs) {
  const byDir = new Map();
  for (const e of pack) (byDir.get(e.dir) ?? byDir.set(e.dir, []).get(e.dir)).push(e);
  const out = new Map(), used = new Set();
  const pass = (pool, min) => {
    const pairs = [];
    rows.forEach((row, i) => {
      if (out.has(i)) return;
      const ru = descs.get(enKey(row.name))?.ru;
      const alias = ALIASES[row.name] && enKey(ALIASES[row.name]);
      const hs = hullSet(row["Корпуса"]);
      for (const e of pool(row)) {
        if (used.has(e.doc._id)) continue;
        const sim = Math.max(alias && enKey(enHalf(e.doc.name)) === alias ? 1 : 0,
          nameSim(row.name, enHalf(e.doc.name)), ru ? nameSim(ru, ruHalf(e.doc.name)) : 0);
        if (sim >= min) pairs.push({ i, e, score: sim + 0.3 * overlap(hs, hullSet(e.doc.system.hulls)) });
      }
    });
    // жадно: сперва лучшие пары, каждый документ — одной строке
    pairs.sort((a, b) => b.score - a.score);
    for (const p of pairs) {
      if (out.has(p.i) || used.has(p.e.doc._id)) continue;
      out.set(p.i, p.e);
      used.add(p.e.doc._id);
    }
  };
  pass(row => byDir.get(row.dir) ?? [], MIN_SIM);
  pass(() => pack, 0.9);   // узел, переложенный книгой в другой раздел (Турели защиты эскадры)
  return out;
}

/** Системные поля узла из строки таблицы поверх прежних. */
export function nodeSystem(row, prev = {}) {
  const props = splitProps(row["Свойства"]);
  const chips = props.map(parseProp).filter(Boolean);
  const special = props.some(p => /^особое$/i.test(p));
  const keep = special ? (prev.shipProps ?? []).filter(c => !chips.some(x => x.key === c.key)) : [];
  const shipProps = [...chips, ...keep];
  const has = k => shipProps.some(c => c.key === k);
  const sys = {
    ...prev,
    kind: row.kind,
    power: powerOf(row, row.kind),
    space: num(row.SPC),
    sp: num(row.SP),
    rarity: num(row.R),
    hulls: row["Корпуса"],
    aspects: props.join(", "),
    shipProps,
    external: has("external"),
    // LC/PC v4 записывает Свойством (чип lc/pc), отдельные поля — старый способ: иначе двойной счёт
    lcBonus: 0,
    pcBonus: 0
  };
  if (row.VS !== undefined) Object.assign(sys, { modChar: "voidShields", modValue: num(row.VS) });
  if (row.DT !== undefined) Object.assign(sys, { modChar: "detection", modValue: num(row.DT) });
  if (row.kind === "weapon") {
    const w = { ...(prev.weapon ?? {}), wType: prev.weapon?.wType === "other" ? "other" : row.wType };
    if (row.S !== undefined) w.strength = num(row.S);
    if (row.Dmg !== undefined) w.damage = dmgOf(row.Dmg);
    if (row.Crit !== undefined) w.crit = num(row.Crit);
    if (row.RNG !== undefined) {
      const r = clean(row.RNG).match(/^(?:(\d+)\s*-\s*)?(\d+)$/);   // «6–40» у нова-орудий
      w.range = r ? Number(r[2]) : prev.weapon?.range ?? 0;
      w.rangeMin = r?.[1] ? Number(r[1]) : 0;
    }
    if (row.GR !== undefined) w.gr = num(row.GR);
    if (row.wType === "nova") w.gr = NOVA_GUN_ROOM;
    w.noAmmo = NO_AMMO.has(row.name);
    sys.weapon = w;
  }
  return sys;
}

export const sourceOf = row => `DoomBC — Книга Пустоты, Глава IV: Узлы, «${row.page}»`;

/** Узел пака после прогона: поля строки, ссылка на раздел, описание из книги, если своего нет. */
export function updatedSystem(row, prev, desc) {
  const sys = nodeSystem(row, prev);
  sys.bookSource = keepPage(sourceOf(row), prev.bookSource);
  if (!sys.description && desc?.html) sys.description = desc.html;
  return sys;
}

const newId = () => {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
};

function main() {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8"));
  const { rows, descs } = readNodes(book);
  const pack = readPack();
  const match = matchRows(rows, pack, descs);
  const template = pack.find(e => e.doc.system.kind === "supplemental").doc;
  const folderId = dir => JSON.parse(fs.readFileSync(path.join(PACK, dir, "_Folder.json"), "utf8"))._id;
  const dupNames = new Map();
  for (const r of rows) dupNames.set(enKey(r.name), (dupNames.get(enKey(r.name)) ?? 0) + 1);
  const report = { updated: 0, same: 0, created: [], moved: [], unknown: new Set() };

  rows.forEach((row, i) => {
    for (const p of splitProps(row["Свойства"])) if (!parseProp(p) && !/^особое$/i.test(p)) report.unknown.add(p.replace(/\s*\(.*$/, ""));
    const hit = match.get(i);
    const d = descs.get(enKey(row.name));
    if (hit) {
      const doc = structuredClone(hit.doc);
      doc.system = updatedSystem(row, doc.system, d);
      const changed = JSON.stringify(doc) !== JSON.stringify(hit.doc);
      if (hit.dir !== row.dir) { doc.folder = folderId(row.dir); report.moved.push(`${doc.name}: ${hit.dir} → ${row.dir}`); }
      const out = path.join(PACK, row.dir, path.basename(hit.file));
      if (!changed && out === hit.file) { report.same++; return; }
      report.updated++;
      if (DRY) return;
      if (out !== hit.file) fs.unlinkSync(hit.file);
      fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
      return;
    }
    const _id = newId();
    const variant = dupNames.get(enKey(row.name)) > 1 ? ` (${row["Корпуса"]})` : "";
    const name = (d?.ru ? `${row.name} / ${d.ru}` : row.name) + variant;
    const doc = {
      name, type: "component", img: template.img, folder: folderId(row.dir),
      system: nodeSystem(row, {
        ...structuredClone(template.system), kind: row.kind, quality: "common", description: d?.html ?? "", notes: "",
        essential: ESSENTIAL.has(row.kind), damaged: false, modChar: "", modValue: 0, shipProps: [],
        weapon: { wType: row.wType ?? "macrobattery", strength: 0, damage: "", crit: 0, range: 0, arc: "" },
        bookSource: sourceOf(row)
      }),
      _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {},
      _stats: template._stats, _key: `!items!${_id}`
    };
    report.created.push(`${row.dir}: ${name}`);
    if (!DRY) fs.writeFileSync(path.join(PACK, row.dir, packFileName(name, _id)), JSON.stringify(doc, null, 2) + "\n");
  });

  const used = new Set([...match.values()].map(e => e.doc._id));
  const orphans = pack.filter(e => !used.has(e.doc._id)).map(e => `${e.dir}: ${e.doc.name} [${e.doc.system.hulls}]`);
  console.log(`${DRY ? "[--dry] " : ""}строк в таблицах: ${rows.length}; совпало ${match.size}; обновлено ${report.updated}, без изменений ${report.same}, новых ${report.created.length}`);
  if (report.moved.length) console.log("ПЕРЕНЕСЕНЫ:\n  " + report.moved.join("\n  "));
  if (report.created.length) console.log("НОВЫЕ:\n  " + report.created.join("\n  "));
  if (orphans.length) console.log("В ПАКЕ, НО НЕ В КНИГЕ:\n  " + orphans.join("\n  "));
  if (report.unknown.size) console.log("Свойства без записи в реестре (остались текстом): " + [...report.unknown].sort().join(", "));
}

// запуск командой, а не импорт из теста
if (process.argv[1]?.endsWith("void-nodes-from-book.mjs")) main();
