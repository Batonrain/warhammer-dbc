// test/tools/toad-psykers-powers.test.mjs
// Генератор компендиума психосил «Жабьей Книги Псайкеров» (Сергей 26.12, 3А):
// разбор шапки силы и порог Истончения Завесы у Демонического Слуги.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readToadPowers, toadPowerSystem, toadTest, disciplineOf, tableDamage } from "../../tools/toad-psykers-powers-from-book.mjs";
import { DAMAGE_TYPES, DAMAGE_SUBTYPES } from "../../module/constants/items.mjs";
import { psyDamagePR } from "../../module/rules/psyker.mjs";
import { resolveCharFormula } from "../../module/helpers/utils.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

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
      .toEqual({ damage: "2d10+PR*3", damageType: "energy", damageSubtype: "flame", penetration: "PR*2", plusFatigue: false, byHand: [] });
    // Химический урон, кубы от PR и слагаемые, которых бросок не знает (приёмка #612).
    expect(tableDamage("<td>PR×10м</td><td>1d10+7+PR C(Tx)</td><td>4</td>")).toMatchObject({ damage: "1d10+7+PR", damageType: "chemical", damageSubtype: "toxic" });
    expect(tableDamage("<td>PR×10м</td><td>½ (окр.▲) PR d10+PR×2 X(Fr)</td><td>4</td>")).toMatchObject({ damage: "½PR(окр.▲)d10+PR*2", damageType: "blast" });
    expect(tableDamage("<td>PR×5м</td><td>2d10+PR+X×3 E</td><td>PR+X×2</td>")).toMatchObject({ damage: "2d10+PR", penetration: "PR", byHand: ["урон +X×3", "Pen +X×2"] });
    expect(tableDamage("<td>Сам</td><td>1d10+PR×2 E</td><td>∞</td>").penetration).toBe("999");
    expect(disciplineOf("УМБРАМАНТИЯ XIX–ГО")).toBe("Умбрамантия XIX–го");
    expect(disciplineOf("СИЛЫ ВАРЛОКОВ")).toBe("warlock");
  });

  it("психотест Логикой и Ловкостью", () => {
    expect(toadTest("Logic–30 vs Инфограждение")).toEqual({ testChar: "int", testMod: -30 });
    expect(toadTest("Trade (Dancer)(A)–20 vs Trade (Dancer)(A)+0")).toEqual({ testChar: "ag", testMod: -20 });
    expect(toadTest("W–40/Logic–40")).toEqual({ testChar: "wp", testMod: -40 });
  });

  it("у каждой силы целая шапка и текст, а урон бросается", () => {
    expect(rows.filter(r => r.garbled || !r.body.length).map(r => r.name)).toEqual([]);
    const chars = { t: { bonus: 4 }, wp: { bonus: 4 } };
    for (const r of rows.filter(x => x.damage)) {
      expect(Object.keys(DAMAGE_TYPES), r.name).toContain(r.damage.damageType);
      if (r.damage.damageSubtype) expect(DAMAGE_SUBTYPES[r.damage.damageSubtype].parent, r.name).toBe(r.damage.damageType);
      expect(resolveCharFormula(psyDamagePR(r.damage.damage, 5, 5), chars, 3), r.name).toMatch(/^\d+d10([+*]\d+)*$/);
    }
  });

  it("компендиум = книга: после правки книги или разбора генератор перезапущен", () => {
    const docs = packDocuments("toad-psychic-powers", "psychicPower").map(d => d.doc);
    const key = (name, system) => `${name}|${system.bookSource}`;
    const pack = new Map(docs.map(d => [key(d.name, d.system), d.system]));
    expect(docs.length).toBe(rows.length);
    for (const r of rows) {
      const want = toadPowerSystem(r);
      expect(pack.get(key(r.name, want)), r.name).toMatchObject(want);
    }
  });
});
