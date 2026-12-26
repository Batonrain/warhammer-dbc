// tools/void-rituals-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ритуалы Книги Пустоты v4 (гл. XIV «Мистика», от «Ритуала Очищения» до
//  «Сосредоточения») → предметы ritual в packs-src/rituals/Пустота.
//  Со страницы — Запись, ассистенты, Ритуал, Результат, Цена, Цена Ошибки;
//  тесты из текста «Ритуал:» — основной тест и прочие пути броска (выбор
//  в окне проведения). Вид Цены Ошибки — по её тексту. Ритуал ищется по
//  имени, _id и чужие поля (req, notes) не трогаются.
//
//  Запуск: node tools/void-rituals-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import { keepPage } from "./void-book-pages.mjs";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName } from "./pack-file-name.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../module/constants/skills.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "packs-src/rituals/Пустота");
const DRY = process.argv.includes("--dry");
export const SOURCE = "DoomBC — Книга Пустоты, Глава XIV: Мистика, «Ритуалы»";

const CHAR = { W: "wp", I: "int", F: "fel", P: "per", S: "s", T: "t", A: "ag", Ag: "ag", WS: "ws", BS: "bs", Inf: "inf", Int: "int", Fel: "fel", Per: "per" };
const SKILL = new Map([
  ...Object.entries(SKILLS_DEF).map(([k, v]) => [v.en, { scope: "plain", key: k }]),
  ...Object.entries(GROUP_SKILLS_DEF).map(([k, v]) => [v.en, { scope: "group", key: k }])
]);
const strip = h => String(h ?? "").replace(/<img[^>]*>/g, "").replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").trim();

/** Абзацы страницы; таблица — строками «ячейка | ячейка». */
function blocks(html) {
  return [...html.replace(/<img[^>]*>/g, "").matchAll(/<p>([\s\S]*?)<\/p>|<table>([\s\S]*?)<\/table>/g)].map(m => m[1] != null ? strip(m[1])
    : [...m[2].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => strip(c[1])).join(" | ")).join("\n"))
    .filter(Boolean);
}

/** Тесты в тексте: «Forbidden Lore (Warp)(I) −10», «Psyniscience (P) +0»; без числа — общий «с −60» после. */
export function parseTests(text) {
  const t = String(text).replace(/[−–]/g, "-");
  const shared = Number(t.match(/\)\s+с\s+([+-]\d+)/)?.[1]) || 0;
  const out = [];
  const re = /([A-Z][A-Za-z-]+(?: [A-Z][A-Za-z-]+)*)\s*(?:\(([A-Z][A-Za-z' ]+)\))?\s*\((W|I|F|P|S|T|Ag|WS|BS|Inf|Int|Fel|Per)\)\s*([+-]\s?\d+)?/g;
  for (const m of t.matchAll(re)) {
    const skill = SKILL.get(m[1]);
    if (!skill) continue;
    const p = { scope: skill.scope, key: skill.key, specialty: m[2]?.trim() ?? "", char: CHAR[m[3]], mod: m[4] != null ? Number(m[4].replace(/\s/g, "")) : shared, label: "" };
    if (!out.some(o => o.key === p.key && o.specialty === p.specialty && o.char === p.char && o.mod === p.mod)) out.push(p);
  }
  return out;
}

export function failureKindOf(text) {
  if (/Отвращения варпа/i.test(text)) return "aversion";
  if (/Варп-Прорыв/i.test(text)) return "peril";
  if (/Феномен/i.test(text)) return "phenomenon";
  return "custom";
}

/** Ритуалы главы XIV по порядку. */
export function readRituals(book) {
  const ch = book.entries.find(e => e.name.startsWith("Глава XIV"));
  const i0 = ch.pages.findIndex(p => p.name === "Ритуалы"), i1 = ch.pages.findIndex(p => p.name === "Псайкана");
  return ch.pages.slice(i0 + 1, i1).map(p => {
    const bs = blocks(p.html);
    const LABELS = ["Требования", "Ассистенты", "Ритуал", "Результат", "Цена Ошибки", "Цена"];
    const parts = { intro: [] };
    let cur = "intro";
    for (const b of bs) {
      const lab = LABELS.find(l => b.startsWith(`${l}:`) || b.startsWith(`${l} :`));
      if (lab) { cur = lab; parts[cur] = [b.slice(b.indexOf(":") + 1).trim()]; } else (parts[cur] ??= []).push(b);
    }
    const j = k => (parts[k] ?? []).join("\n\n");
    const req = j("Требования");
    const [assist, assistSkill = ""] = j("Ассистенты").split("|").map(s => s.trim());
    const [aMin, aMax] = (assist.match(/(\d+)\s*[–-]\s*(\d+)/) ?? [0, 0, 0]).slice(1).map(Number);
    return { name: p.name, intro: parts.intro, requirement: req, record: Number(req.match(/Запись \((\d+)\)/)?.[1]) || 0,
      assistMin: aMin, assistMax: aMax, assistSkill, procedure: j("Ритуал"), result: j("Результат"), cost: j("Цена"), failureCost: j("Цена Ошибки"),
      tests: parseTests(j("Ритуал")) };
  });
}

/** system ритуала по строке книги поверх прежнего. */
export function ritualSystem(r, prev = {}) {
  const [first, ...rest] = r.tests;
  return { ...prev,
    description: r.intro.map(x => `<p>${x}</p>`).join("") + `<p><strong>Требования:</strong> ${r.requirement}</p>`
      + (r.assistSkill ? `<p><strong>Ассистенты:</strong> ${r.assistMin}–${r.assistMax}, ${r.assistSkill}</p>` : ""),
    bookSource: keepPage(SOURCE, prev.bookSource), source: SOURCE, ritualType: "void", failureType: "other", record: r.record, assistMin: r.assistMin, assistMax: r.assistMax,
    procedure: r.procedure, result: r.result, cost: r.cost, failureCost: r.failureCost,
    failureKind: failureKindOf(r.failureCost), noTest: !first,
    testSkillScope: first?.scope ?? "", testSkillKey: first?.key ?? "", testSpecialty: first?.specialty ?? "",
    testChar: first?.char ?? "int", testMod: first?.mod ?? 0, rollPaths: rest };
}

const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const newId = () => [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
export const readPack = () => fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "_Folder.json")
  .map(f => ({ file: path.join(DIR, f), doc: JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) })) : [];
const STATS = { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null };

function main() {
  const rows = readRituals(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/void.json"), "utf8")));
  if (!DRY && !fs.existsSync(DIR)) {
    fs.mkdirSync(DIR);
    const _id = newId();
    fs.writeFileSync(path.join(DIR, "_Folder.json"), JSON.stringify({ name: "Пустота", type: "Item", folder: null, sorting: "a",
      _id, description: "", sort: 0, color: null, flags: {}, _stats: STATS, _key: `!folders!${_id}` }, null, 2) + "\n");
  }
  const folder = fs.existsSync(DIR) ? JSON.parse(fs.readFileSync(path.join(DIR, "_Folder.json"), "utf8"))._id : "";
  const pack = readPack();
  let changed = 0, created = 0;
  for (const r of rows) {
    const hit = pack.find(e => e.doc.name === r.name);
    const base = hit?.doc ?? (() => { const _id = newId(); return { name: r.name, type: "ritual", img: "icons/svg/book.svg",
      folder, system: { notes: "", extraMods: [], conditionsGranted: [] }, _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: STATS, _key: `!items!${_id}` }; })();
    const doc = { ...base, system: ritualSystem(r, base.system) };
    if (JSON.stringify(doc) === JSON.stringify(base)) continue;
    hit ? changed++ : created++;
    if (!DRY) fs.writeFileSync(hit?.file ?? path.join(DIR, packFileName(r.name, doc._id)), JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`${DRY ? "[--dry] " : ""}ритуалов в книге: ${rows.length}; обновлено ${changed}, новых ${created}`);
}

if (process.argv[1]?.endsWith("void-rituals-from-book.mjs")) main();
