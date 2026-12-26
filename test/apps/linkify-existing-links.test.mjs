// Ссылка, уже стоящая в тексте книги (таблица эскадр Книги Пустоты, V4-6),
// не получает вторую ссылку внутрь подписи при сборке книги.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { indexNames, linkify } from "../../module/apps/books.mjs";

describe("linkify и готовые ссылки", () => {
  const index = indexNames([{ name: "Cobra / Кобра", uuid: "Compendium.x.items.Item.hull" }]);

  it("имя внутри готовой ссылки не трогается, свободное — связывается", () => {
    const html = "<p>2 @UUID[Compendium.x.bestiary.Actor.ship]{Кобра} и Кобра</p>";
    expect(linkify(html, index)).toBe("<p>2 @UUID[Compendium.x.bestiary.Actor.ship]{Кобра} и @UUID[Compendium.x.items.Item.hull]{Кобра}</p>");
  });
});

// QA Книги Пустоты 25.12: первое слово длинного термина вело на постороннюю запись.
describe("linkify: часть длинного термина — не ссылка", () => {
  const index = indexNames([
    { name: "Rugged / Простая", uuid: "U.rugged" }, { name: "Enduring / Стойкий", uuid: "U.enduring" },
    { name: "Ancient / Древний", uuid: "U.ancient" }, { name: "Forge / Кузница", uuid: "U.forge" },
    { name: "Орки", uuid: "U.orks" }, { name: "Flyer", uuid: "U.flyer" }, { name: "«Мучитель»", uuid: "U.mauler" }
  ]);
  const links = html => [...linkify(html, index).matchAll(/@UUID\[([^\]]+)\]/g)].map(m => m[1]);

  it("Rugged Hull и Enduring Spirit (и разрезанные импортом из docx) — без ссылок", () => {
    expect(links("<p>получает Rugged Hull (−5) и Enduring Spirit (−1)</p>")).toEqual([]);
    expect(links("<p><strong>Rugged</strong><strong> </strong><strong>Hull</strong><strong> (+3)</strong></p>")).toEqual([]);
  });

  it("жирное «Древний и мудрый» и «Кузница Титана» в кавычках — без ссылок", () => {
    expect(links("<p><strong>Древний и мудрый</strong>: дух корабля</p>")).toEqual([]);
    expect(links("<p>скопировать СШК «Кузница Титана»</p>")).toEqual([]);
  });

  it("сам термин, термин с рейтингом, перечень и имя в кавычках — со ссылкой", () => {
    expect(links("<p>Черта Rugged.</p>")).toEqual(["U.rugged"]);
    expect(links("<p><strong>Flyer</strong><strong> (6)</strong></p>")).toEqual(["U.flyer"]);
    expect(links("<p><strong>Орки или Космодесант</strong></p>")).toEqual(["U.orks"]);
    expect(links("<p>Mauler/«Мучитель»</p>")).toEqual(["U.mauler"]);
  });
});

describe("linkify и «Логис-келья»", () => {
  const index = indexNames([{ name: "Body / Тело", uuid: "U.body" }]);
  const note = '<blockquote class="wh-logis-note"><p>Вкладка <strong>Тело</strong>.</p></blockquote>';
  const guide = '<section class="wh-logis-guide"><h2>Тело</h2><p>Тело</p></section>';

  it("врезка и гайд остаются как есть, а текст книги рядом получает ссылку", () => {
    expect(linkify(`${note}<p>Тело</p>`, index)).toBe(`${note}<p>@UUID[U.body]{Тело}</p>`);
    expect(linkify(guide, index)).toBe(guide);
  });
});
