// Страницы Книги Пустоты v4 по последней вёрстке Word (V1-3).
import { describe, it, expect } from "vitest";
import { headingsFromXml, parseSource, pageFor, withPage, keepPage } from "../../tools/void-book-pages.mjs";

const p = (style, text, br = "") => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r>${br}<w:t>${text}</w:t></w:r></w:p>`;
const BR = "<w:lastRenderedPageBreak/>";

describe("страницы из Word-файла", () => {
  const xml = p("1", "Глава IV: Узлы") + p("a0", "текст") + p("2", "Мостик", BR) + p("a0", "ещё" + "", BR)
    + p("3", "Aimer (±X)/Целеуказатель") + p("1", "Глава XII: Таланты", BR) + p("2", "Мостик");

  it("страница = 1 + отметки разрыва до заголовка; глава запоминается", () => {
    const h = headingsFromXml(xml);
    expect(h.map(x => [x.page, x.text])).toEqual([[1, "Глава IV: Узлы"], [2, "Мостик"], [3, "Aimer (±X)/Целеуказатель"],
      [4, "Глава XII: Таланты"], [4, "Мостик"]]);
    expect(h[1].chapter).toBe("Глава IV: Узлы");
  });

  it("предмет — по своему заголовку, иначе по разделу своей главы", () => {
    const h = headingsFromXml(xml);
    const src = parseSource("DoomBC — Книга Пустоты, Глава IV: Узлы, «Мостик»");
    expect(pageFor(h, "Aimer (±X) / Целеуказатель", src)).toBe(3);
    expect(pageFor(h, "Combat Bridge / Боевой мостик", src)).toBe(2);   // не «Мостик» гл. XII
    expect(withPage(src, 2)).toBe("DoomBC — Книга Пустоты, Глава IV: Узлы, «Мостик», стр. 2");
  });

  it("старые страницы v2 у корпусов пересчитываются по разделу гл. III", () => {
    expect(parseSource("DoomBC — Книга Пустоты, Крейсеры, стр. 142-159")).toEqual({ chapter: "Глава III: Корпуса", section: "Крейсеры", tail: "" });
  });

  it("генератор не стирает проставленную страницу", () => {
    expect(keepPage("A, «Б»", "A, «Б», стр. 7")).toBe("A, «Б», стр. 7");
    expect(keepPage("A, «В»", "A, «Б», стр. 7")).toBe("A, «В»");
  });
});
