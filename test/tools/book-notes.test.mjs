// test/tools/book-notes.test.mjs
// Врезки и компендиум «Логис-келья»: каждая врезка из tools/book-notes.json стоит в своей
// книге слово в слово, ведёт на живой гайд и называет кнопки так, как они подписаны в игре,
// а у каждой книги и каждого допправила есть своя глава.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../../tools/packs.mjs";
import { applyNotes, bookFile, loadNotes, notePosition } from "../../tools/book-notes.mjs";
import { BOOK_PACKS } from "../../module/apps/books.mjs";
import { FEATURES } from "../../module/constants/features.mjs";

const list = loadNotes();
const read = slug => JSON.parse(readFileSync(bookFile(slug), "utf8"));
const cell = read("logis").entries;
const pages = cell.flatMap(e => e.pages);
const chapters = Object.values(list.chapters);

const UI = [join(ROOT, "warhammer-dbc.mjs"), ...["templates", "module"].flatMap(dir =>
  readdirSync(join(ROOT, dir), { recursive: true }).map(f => join(ROOT, dir, String(f))))]
  .filter(f => /\.(hbs|mjs)$/.test(f))
  .map(f => readFileSync(f, "utf8")).join("\n")
  .replace(/\{\{!--[\s\S]*?--\}\}/g, "").replace(/^\s*(?:\/\/|\/?\*).*$/gm, "")   // подпись в комментарии — не подпись
  .replaceAll("&nbsp;", " ").toLowerCase();
const strange = html => [...html.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1])
  .filter(label => !UI.includes(label.toLowerCase()));

describe("врезки «Логис-кельи»", () => {
  it.each([...new Set(list.notes.map(n => n.book))])("%s: врезки на месте — иначе node tools/book-notes.mjs", slug => {
    const { data, lost } = applyNotes(read(slug), slug, list);
    expect(lost, "якорь пропал из текста книги").toEqual([]);
    expect(data).toEqual(read(slug));
  });

  it("главы и гайды в компендиуме те же, что в списке", () => {
    expect(cell.map(e => [e._id, e.name, e.pages.map(p => [p._id, p.name])])).toEqual(
      Object.entries(list.chapters).map(([key, c]) => [c.id, c.name,
        Object.values(list.guides).filter(g => g.chapter === key).map(g => [g.page, g.name])]));
  });

  it("у каждой книги и каждого переключателя настроек есть глава", () => {
    const books = BOOK_PACKS.map(b => b.slug).filter(s => s !== "logis");
    expect(books.filter(s => !chapters.some(c => c.books.includes(s)))).toEqual([]);
    expect(Object.keys(FEATURES).filter(f => !chapters.some(c => c.features.includes(f)))).toEqual([]);
  });

  it("из каждой книги врезка ведёт в главу этой книги", () => {
    const later = ["void"];   // врезки Книги Пустоты встанут после переноса версии 4 (ЛК-15)
    const linked = new Set(list.notes.map(n => `${n.book} → ${list.guides[n.guide].chapter}`));
    const wanted = Object.entries(list.chapters).flatMap(([key, c]) => c.books.map(b => `${b} → ${key}`));
    expect(wanted.filter(w => !linked.has(w) && !later.includes(w.split(" ")[0]))).toEqual([]);
  });

  it("жирным — только подписи, которые есть в игре", () => {
    expect(list.notes.filter(n => strange(n.text).length).map(n => `${n.id}: ${strange(n.text)}`)).toEqual([]);
    expect(pages.filter(p => strange(p.html).length).map(p => `${p.name}: ${strange(p.html)}`)).toEqual([]);
  });

  it("врезка короткая: не длиннее 330 знаков, номера не повторяются", () => {
    expect(list.notes.filter(n => n.text.replace(/<[^>]+>/g, "").length > 330).map(n => n.id)).toEqual([]);
    expect(new Set(list.notes.map(n => n.id)).size).toBe(list.notes.length);
  });

  it("якорь обязан быть один на странице", () => {
    expect(notePosition("<p>а</p><p>б</p>", { after: "а", tag: "p" })).toBe(8);
    expect(notePosition("<p>а</p><p>а</p>", { after: "а", tag: "p" })).toBe(-1);
    expect(notePosition("<p>а</p>", { after: "нет", tag: "p" })).toBe(-1);
    expect(notePosition("<p>а</p>", { after: "", tag: "" })).toBe(0);
  });
});
