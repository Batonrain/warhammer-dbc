// test/tools/toad-psykers-powers.test.mjs
// Генератор компендиума психосил «Жабьей Книги Псайкеров» (Сергей 26.12, 3А):
// разбор шапки силы и порог Истончения Завесы у Демонического Слуги.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readToadPowers, disciplineOf, tableDamage } from "../../tools/toad-psykers-powers-from-book.mjs";

const book = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../packs-src/books/toad-psykers.json"), "utf8"));
const rows = readToadPowers(book);
const byName = n => rows.find(r => r.name.startsWith(n));

describe("психосилы «Жабьей Книги Псайкеров»", () => {
  it("силы всех трёх разделов, без Чудес Веры", () => {
    expect(rows.length).toBeGreaterThan(400);
    expect(new Set(rows.map(r => r.section))).toEqual(new Set(["Психосилы Ксеносов", "Психосилы Имперцев", "Психосилы Хаоса"]));
    expect(rows.some(r => r.entry === "ЧУДЕСА ВЕРЫ")).toBe(false);
  });

  it("Демонический Слуга: шапка и порог Истончения Реальности 0", () => {
    expect(byName("Diabolic Savant")).toMatchObject({
      cost: 550, prRequired: 5, requirement: "Метка Тзинча, Host of Fiends", action: "full",
      sustainable: true, sustainAction: "full", testChar: "wp", testMod: -20, range: "PR×10м",
      discipline: "tzeentch", veilMin: 0, pdfPage: expect.any(String)
    });
    expect(byName("Augment").veilMin).toBeNull();
  });

  it("урон атакующей силы из таблицы, дисциплина из названия страницы", () => {
    expect(tableDamage("<td>PR×20</td><td>2d10+PR×3 E(Fl)</td><td>PR×2</td>"))
      .toEqual({ damage: "2d10+PR*3", damageType: "energy", penetration: "PR*2", plusFatigue: false });
    expect(disciplineOf("УМБРАМАНТИЯ XIX–ГО")).toBe("Умбрамантия XIX–го");
    expect(disciplineOf("СИЛЫ ВАРЛОКОВ")).toBe("warlock");
  });
});
