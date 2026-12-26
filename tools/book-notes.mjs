// tools/book-notes.mjs
// Врезки в книгах, ведущие в компендиум «Логис-келья» (book-logis). Источник истины —
// tools/book-notes.json: врезку правят там, а не в тексте книги. Сторож: test/tools/book-notes.test.mjs.
//
//   node tools/book-notes.mjs            — вписать врезки во все книги списка
//   node tools/book-notes.mjs core void  — только в перечисленные
//
// Повторный запуск ничего не меняет: старые врезки снимаются и ставятся заново.
// Поэтому после переноса книги из docx достаточно запустить скрипт ещё раз.

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { abs, SRC_ROOT } from "./packs.mjs";

const NOTE = /<blockquote class="wh-logis-note">[\s\S]*?<\/blockquote>/g;

export const loadNotes = () => JSON.parse(readFileSync(abs("tools/book-notes.json"), "utf8"));
export const bookFile  = slug => abs(`${SRC_ROOT}/books/${slug}.json`);

/** Готовый HTML врезки. Подпись ссылки — в «ёлочках»: иначе её снимет tools/book-source.mjs::unlink. */
export function noteHtml(note, { chapters, guides }) {
  const guide = guides[note.guide];
  if (!guide) throw new Error(`${note.id}: нет гайда «${note.guide}»`);
  const uuid = `Compendium.warhammer-dbc.book-logis.JournalEntry.${chapters[guide.chapter].id}.JournalEntryPage.${guide.page}`;
  return `<blockquote class="wh-logis-note"><p>${note.text} Подробнее: @UUID[${uuid}]{«${guide.name}»}.</p></blockquote>`;
}

/** Место врезки в чистом HTML: после первого закрытия note.tag за якорем; −1 — якоря нет или он не один. */
export function notePosition(html, { after, tag }) {
  if (!after) return 0;
  const at = html.indexOf(after);
  if (at < 0 || html.indexOf(after, at + 1) >= 0) return -1;
  const end = html.indexOf(`</${tag}>`, at);
  return end < 0 ? -1 : end + tag.length + 3;
}

/** Книга с врезками из списка: { data, lost } — lost называет врезки, чьё место не нашлось. */
export function applyNotes(source, slug, list) {
  const data = structuredClone(source);
  const pages = new Map(data.entries.flatMap(e => e.pages).map(p => [p._id, p]));
  for (const p of pages.values()) if (p.html) p.html = p.html.replace(NOTE, "");
  const lost = [];
  const places = [];
  for (const note of list.notes.filter(n => n.book === slug)) {
    const page = pages.get(note.page);
    const pos = page ? notePosition(page.html, note) : -1;
    if (pos < 0) lost.push(note.id);
    else places.push({ page, pos, html: noteHtml(note, list) });
  }
  // С конца страницы к началу: вставка не сдвигает ещё не использованные места.
  for (const { page, pos, html } of places.sort((a, b) => b.pos - a.pos))
    page.html = page.html.slice(0, pos) + html + page.html.slice(pos);
  return { data, lost };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const list = loadNotes();
  const only = process.argv.slice(2);
  for (const slug of new Set(list.notes.map(n => n.book))) {
    if (only.length && !only.includes(slug)) continue;
    const raw = readFileSync(bookFile(slug), "utf8");
    const { data, lost } = applyNotes(JSON.parse(raw), slug, list);
    const next = JSON.stringify(data, null, 1) + "\n";
    if (next !== raw) writeFileSync(bookFile(slug), next);
    console.log(`${slug}: ${next === raw ? "без изменений" : "записано"}`);
    if (lost.length) { console.error(`${slug}: не нашлось место для ${lost.join(", ")}`); process.exitCode = 1; }
  }
}
