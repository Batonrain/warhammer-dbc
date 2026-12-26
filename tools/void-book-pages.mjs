// tools/void-book-pages.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Номера страниц Книги Пустоты v4 в «Книге-источнике» предметов (V1-3).
//
//  Страницы берутся прямо из Word-файла книги (из него собирается PDF): Word
//  при сохранении отмечает, где по его последней вёрстке начиналась страница
//  (w:lastRenderedPageBreak). Страница раздела — 1 + число таких отметок до
//  его заголовка. Предмет ищется сперва по заголовку со своим именем
//  («Aimer (±X)/Целеуказатель»), потом по разделу из bookSource.
//
//  Запуск (после генераторов void-*-from-book, они пишут bookSource без страниц):
//    node tools/void-book-pages.mjs "<путь>/DoomBC_Void (v4).docx" [--dry]
// ════════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/\s*\/\s*/g, "/").replace(/[«»"]/g, "").replace(/\s+/g, " ").trim();

/** Заголовки документа со страницей и главой: [{ page, level, text, chapter }]. */
export function headingsFromXml(xml) {
  const out = [];
  let page = 1, chapter = "";
  for (const m of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const p = m[0];
    const style = p.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? "";
    const breaks = (p.match(/<w:lastRenderedPageBreak\/>/g) || []).length;
    const text = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(t => t[1]).join("").trim();
    // отметка до первого текста абзаца — абзац уже начинается на новой странице
    const before = breaks && p.indexOf("<w:lastRenderedPageBreak/>") < p.search(/<w:t[ >]/) ? 1 : 0;
    page += before;
    if (/^[1-6]$/.test(style) && text) {
      if (style === "1" && /^Глава /.test(text)) chapter = text;
      out.push({ page, level: Number(style), text, chapter });
    }
    page += breaks - before;
  }
  return out;
}

const CLASS_SECTIONS = /^(Транспорты|Рейдеры|Фрегаты|Лёгкие крейсеры|Крейсеры|Линейные крейсеры|Гранд-крейсеры|Линкоры)$/;

/** Разбор bookSource книги: { chapter, section, tail } или null. */
export function parseSource(src) {
  const s = String(src ?? "");
  if (!/Книга Пустоты/.test(s)) return null;
  const tail = s.match(/\s\([^)]*\)$/)?.[0] ?? "";
  const body = s.slice(0, s.length - tail.length);
  let m = body.match(/Книга Пустоты, (Глава [IVXLC]+[^,]*), «([^»]+)»/);
  if (m) return { chapter: m[1], section: m[2], tail };
  m = body.match(/Книга Пустоты, ([^,«]+), стр\. [\d–-]+$/);
  if (m && CLASS_SECTIONS.test(m[1].trim())) return { chapter: "Глава III: Корпуса", section: m[1].trim(), tail };
  m = body.match(/Книга Пустоты, «([^»]+)», стр\. [\d–-]+$/);
  if (m) return { chapter: "", section: m[1], tail };
  return null;
}

/** Страница предмета: заголовок с его именем, иначе раздел bookSource (в его главе). */
export function pageFor(heads, name, src) {
  const inCh = h => !src.chapter || norm(h.chapter) === norm(src.chapter);
  const nm = norm(name), ru = norm(String(name).split(" / ").pop());
  const own = heads.find(h => inCh(h) && (norm(h.text) === nm || norm(h.text).split("/").pop() === ru));
  if (own) return own.page;
  const sec = norm(src.section);
  const hit = heads.find(h => inCh(h) && (norm(h.text) === sec || norm(h.text).split("/").pop() === sec));
  return hit?.page ?? null;
}

/** Генератору: прежний bookSource со страницей, если без неё он совпадает с новым (страницы ставит этот скрипт). */
export const keepPage = (fresh, prev) => (prev && (prev === fresh || prev.startsWith(`${fresh}, стр. `)) ? prev : fresh);

export function withPage(src, page) {
  const { chapter, section, tail } = src;
  return `DoomBC — Книга Пустоты, ${chapter ? `${chapter}, ` : ""}«${section}», стр. ${page}${tail}`;
}

function main() {
  const docx = process.argv[2];
  if (!docx || !fs.existsSync(docx)) throw new Error("укажите путь к DoomBC_Void (v4).docx");
  // bsdtar Windows читает zip; GNU tar из Git Bash принял бы «C:» за адрес сервера
  const xml = execFileSync(process.platform === "win32" ? "C:/Windows/System32/tar.exe" : "tar", ["-xOf", docx, "word/document.xml"], { maxBuffer: 1 << 30 }).toString("utf8");
  const heads = headingsFromXml(xml);
  let changed = 0, missed = [];
  for (const f of fs.readdirSync(path.join(ROOT, "packs-src"), { recursive: true }).map(String)) {
    if (!f.endsWith(".json") || f.startsWith("books")) continue;
    const file = path.join(ROOT, "packs-src", f);
    const text = fs.readFileSync(file, "utf8");
    const doc = JSON.parse(text);
    const src = parseSource(doc.system?.bookSource);
    if (!src) continue;
    const page = pageFor(heads, doc.name, src);
    if (!page) { missed.push(`${doc.name} — ${doc.system.bookSource}`); continue; }
    const next = withPage(src, page);
    if (next === doc.system.bookSource) continue;
    doc.system.bookSource = next;
    changed++;
    if (!process.argv.includes("--dry")) fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  }
  console.log(`страниц в книге: ${heads.at(-1)?.page}; обновлено: ${changed}; без страницы: ${missed.length}`);
  if (missed.length) console.log(missed.slice(0, 20).join("\n"));
}

if (process.argv[1]?.endsWith("void-book-pages.mjs")) main();
