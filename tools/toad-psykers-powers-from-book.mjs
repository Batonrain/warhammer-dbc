// tools/toad-psykers-powers-from-book.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы «Жабьей Книги Псайкеров» (packs-src/books/toad-psykers.json) →
//  отдельный компендиум packs-src/toad-psychic-powers (решение Сергея 26.12,
//  вопрос 3А: «завести все силы книги отдельным компендиумом»).
//  Берутся разделы «Психосилы Ксеносов / Имперцев / Хаоса»; сила — заголовок
//  h4 со строкой «Психотест». «Чудеса Веры» — не психосилы (книга так и пишет),
//  они не заводятся. Разбор шапки — общий с Книгой Пустоты
//  (void-psykana-from-book.mjs::readDisciplinePowers). Сила ищется по имени в
//  своей папке: _id и чужие поля (флаги, механика) не трогаются.
//
//  Запуск: node tools/toad-psykers-powers-from-book.mjs [--dry]
// ════════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { packFileName, safe } from "./pack-file-name.mjs";
import { readDisciplinePowers, readDir, parseTest } from "./void-psykana-from-book.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
export const PACK = "toad-psychic-powers";
const OUT = path.join(ROOT, "packs-src", PACK);
const DRY = process.argv.includes("--dry");
const SRC = "DoomBC — Жабья Книга Псайкеров";
const SECTIONS = ["Психосилы Ксеносов", "Психосилы Имперцев", "Психосилы Хаоса"];
const SKIP_ENTRIES = ["ЧУДЕСА ВЕРЫ"];

/** Страница книги → ключ дисциплины, если такая уже есть в системе (constants/disciplines.mjs). */
const DISC = {
  "СИЛЫ ВАРЛОКОВ": "warlock", "СИЛЫ ПРОВИДЦЕВ": "farseer", "СИЛЫ ПУСТОТНОГО МЕЧТАТЕЛЯ": "voidDreamer",
  "СИЛЫ РЕВЕНАНТОВ": "revenant", "ЛИБРАРИУМ": "librarium", "ТЕХНОМАНТИЯ": "technomancy",
  "Колдовство": "sorcery", "Дисциплина Слаанеш": "slaanesh", "Дисциплина Нургла": "nurgle", "Дисциплина Тзинча": "tzeentch"
};
/** Прочие — названием страницы: «ГЕОКИНЕЗИС» → «Геокинезис», «УМБРАМАНТИЯ XIX–ГО» → «Умбрамантия XIX–го». */
export function disciplineOf(page) {
  if (DISC[page]) return DISC[page];
  if (page !== page.toUpperCase()) return page;
  const low = page.toLowerCase().replace(/(^|\s)([ivxlc]+)(?=–)/g, (_, s, r) => s + r.toUpperCase());
  return low[0].toUpperCase() + low.slice(1);
}

// «Полное действие», «Полудействие», «Нет» — в «Жабьей» со строчной буквы, общий разбор Книги Пустоты их не узнаёт.
const ACT = [[/^полн/i, "full"], [/^полу/i, "half"], [/^реакц/i, "reaction"], [/^свобод/i, "free"], [/^дл/i, "extended"]];
const actOf = t => ACT.find(([re]) => re.test(String(t).trim()))?.[1] ?? "";
const DMG = { E: "energy", R: "rending", I: "impact", X: "blast", C: "chemical" };
const SUBTYPE = { Cr: "crushing", Fr: "fragmentation", El: "electrical", Fl: "flame", Ls: "laser", Tx: "toxic" };

/** «Logic–30» — Логика (I), «Trade (Dancer)(A)–20» — Ловкость: общий разбор Книги Пустоты их не узнаёт. */
export function toadTest(t) {
  const m = String(t).replace(/[−–]/g, "-").match(/^(Logic|Trade \([^)]*\)\(A\))\s*([+-]\d+)/);
  return m ? { testChar: m[1] === "Logic" ? "int" : "ag", testMod: Number(m[2]) } : parseTest(t);
}

/**
 * Строка таблицы силы «PR×20 | 2d10+PR E(Fl) | PR | Blast…» → урон, тип, пробитие.
 * X (Обиды, присоединившиеся псайкеры) и Порча цели броску неизвестны — такие слагаемые уходят в byHand.
 */
export function tableDamage(html) {
  const m = html.match(/<td>([^<X]*d10[^<]*?)\s+([ERIXC])(?:\(([^)]*)\))?<\/td><td>([^<]*)<\/td>/);
  if (!m) return null;
  const byHand = [];
  const f = (v, what) => v.replace(/\s/g, "").replace(/×/g, "*").replace("½(окр.▲)PR", "½PR(окр.▲)").replace("∞", "999")
    .replace(/(?:^|\+)(?:\d\*)?(?:X|Cor\.b\*|Cor\.$)(?:\*?\d)?/g, t => { byHand.push(`${what} +${t.replace("+", "").replace("*", "×")}`); return ""; });
  return { damage: f(m[1], "урон"), damageType: DMG[m[2]], damageSubtype: SUBTYPE[m[3]] ?? "", penetration: f(m[4], "Pen") || "0", plusFatigue: false, byHand };
}

const strip = h => String(h ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** Все силы книги: { section, entry, page, pdfPage, ...разбор шапки }. */
export function readToadPowers(book) {
  const out = [];
  let section = null;
  for (const e of book.entries) {
    const sec = SECTIONS.find(s => e.name.includes(s));
    if (!e.pages.length) { section = sec ?? null; continue; }
    if (!section || SKIP_ENTRIES.includes(e.name)) continue;
    for (const p of e.pages) {
      const parts = p.html.split("<h4>");
      let offset = parts[0].length;
      for (const part of parts.slice(1)) {
        const pdfPage = [...p.html.slice(0, offset).matchAll(/data-pdf-page="(\d+)"/g)].pop()?.[1] ?? "";
        offset += part.length + 4;
        const name = part.slice(0, part.indexOf("</h4>"));
        const body = part.slice(part.indexOf("</h4>") + 5).split("<h3>")[0];
        // Сила — шапка с ценой «N xp |» или строка «Психотест»; «Руна Судьбы», вводные h4 — не силы.
        if (!/Психотест|xp\s*\|/.test(body)) continue;
        const [r] = readDisciplinePowers(`<h5>${name}</h5>${body}`, disciplineOf(p.name));
        // У «Жабьей» требование пишется «PR 5» без плюса — общий разбор его не видит.
        const pr = r.prRequired > 1 ? r.prRequired : Number(r.requirement.match(/PR\s*(\d+)/)?.[1]) || 1;
        const requirement = r.requirement.replace(/^PR\s*\d+\+?\s*,?\s*/, "").trim();
        const text = body.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
        const veil = text.match(/Истончении Реальности (-?\d+) или выше/);
        const [, act = "", sus = ""] = text.match(/Действие\s*:\s*(.+?)\s+Поддержание\s*:\s*(.+?)(?=\s+Психотест|\s+Тип|$)/) ?? [];
        const [, test = r.test, range = r.range] = text.match(/Психотест\s*:\s*(.+?)\s+Дальность\s*:\s*(.+?)(?=\s+Тип\s*:|$)/) ?? [];
        const dmg = r.powerType === "attack" ? (r.damage ?? tableDamage(body)) : null;
        out.push({ ...r, prRequired: pr, requirement, veilMin: veil ? Number(veil[1]) : null,
          action: actOf(act) || r.action, sustainable: !!sus && !/^(нет|—|-)/i.test(sus.trim()),
          sustainAction: actOf(sus) || "free", test, ...toadTest(test), opposed: /vs/.test(test), range: range.trim(), damage: dmg,
          garbled: !/Психотест/.test(text) || !r.types.filter(Boolean).length,
          section, entry: e.name, page: p.name, pdfPage });
      }
    }
  }
  return out;
}

/** system силы по строке книги поверх прежнего. */
export function toadPowerSystem(r, prev = {}) {
  const text = r.body.map(strip).join(" ");
  const head = `${r.types.join(", ")}. Психотест: ${r.test}. Треб.: PR ${r.prRequired}+${r.requirement ? `, ${r.requirement}` : ""}.`;
  return { ...prev,
    description: r.body.map(p => `<p>${p}</p>`).join(""),
    notes: r.damage ? `Урон — из карточки${r.damage.plusFatigue ? " (прибавку «+ уровень Усталости цели» — добавить руками)" : ""}${r.damage.byHand?.length ? ` (добавить руками: ${r.damage.byHand.join(", ")})` : ""}; прочие эффекты по тексту применяет МИ/игрок.`
      : "Не автоматизировано: эффект по тексту силы применяет МИ/игрок.",
    cost: r.cost, discipline: r.discipline, subtype: "",
    powerType: r.powerType, shootSubtype: r.shootSubtype, extraTypes: r.extraTypes,
    requirement: r.requirement, prRequired: r.prRequired, veilMin: r.veilMin, testChar: r.testChar, testMod: r.testMod,
    action: r.action, range: r.range, sustainable: r.sustainable, sustainAction: r.sustainAction,
    ...(r.damage ? { damage: r.damage.damage, damageType: r.damage.damageType, ...(r.damage.damageSubtype ? { damageSubtype: r.damage.damageSubtype } : {}), penetration: r.damage.penetration } : { damage: "", damageType: "energy", penetration: "0" }),
    effect: `${head} ${text}`,
    bookSource: `${SRC}, «${r.page}»${r.pdfPage ? `, стр. ${r.pdfPage}` : ""}` };
}

const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const newId = () => [...randomBytes(16)].map(b => abc[b % abc.length]).join("");
const STATS = { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: "14.365", systemId: "warhammer-dbc", systemVersion: "0.1.0", lastModifiedBy: null };

/** Папка (создаётся при первом запуске, дальше её _id берётся с диска). */
function folder(dir, name, parent) {
  const file = path.join(dir, "_Folder.json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"))._id;
  const _id = newId();
  if (!DRY) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ name, type: "Item", folder: parent, sorting: "a",
      _id, description: "", sort: 0, color: null, flags: {}, _stats: STATS, _key: `!folders!${_id}` }, null, 2) + "\n");
  }
  return _id;
}

function main() {
  const rows = readToadPowers(JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/toad-psykers.json"), "utf8")));
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src/books/toad-psykers.json"), "utf8"));
  const pagesOf = entry => book.entries.find(e => e.name === entry).pages.length;
  let changed = 0, created = 0;
  for (const r of rows) {
    let dir = path.join(OUT, safe(r.section));
    let parent = folder(dir, r.section, null);
    // Глава из нескольких страниц-дисциплин — своя папка, страница внутри.
    if (pagesOf(r.entry) > 1) { dir = path.join(dir, safe(r.entry)); parent = folder(dir, r.entry, parent); }
    dir = path.join(dir, safe(r.page));
    const fid = folder(dir, r.page, parent);
    const hit = readDir(dir).find(e => e.doc.name === r.name);
    const base = hit?.doc ?? (() => { const _id = newId(); return { name: r.name, type: "psychicPower",
      img: "systems/warhammer-dbc/assets/item-icons/psychicpower.svg", folder: fid,
      system: {}, _id, effects: [], sort: 0, ownership: { default: 0 }, flags: {}, _stats: STATS, _key: `!items!${_id}` }; })();
    const doc = { ...base, system: toadPowerSystem(r, base.system) };
    if (JSON.stringify(doc) === JSON.stringify(base)) continue;
    hit ? changed++ : created++;
    if (!DRY) fs.writeFileSync(hit?.file ?? path.join(dir, packFileName(r.name, doc._id)), JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`${DRY ? "[--dry] " : ""}сил в книге: ${rows.length}; обновлено ${changed}, новых ${created}`);
  const bad = rows.filter(r => r.garbled);
  if (bad.length) console.log(`Шапка неполная (текст книги перемешан) — ${bad.length}:\n  ${bad.map(r => `${r.name} (стр. ${r.pdfPage})`).join("\n  ")}`);
}

if (process.argv[1]?.endsWith("toad-psykers-powers-from-book.mjs")) main();
