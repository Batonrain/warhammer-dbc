// test/data/psy-resist-data.test.mjs
//
// core-5 п.10: у 22 психосил книжная строка «Психотест X vs Y±N» требует
// встречного теста цели, а поле resistChar было пустым — кнопка теста
// Сопротивления не появлялась. Сторож: поле совпадает со строкой книги.

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = "packs-src/psychic-powers";
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : f.endsWith(".json") && files.push(p); } })(ROOT);
const docs = files.map(f => JSON.parse(fs.readFileSync(f, "utf8")));
const MAP = { W: "wp", T: "t", Inf: "inf" };

const NAMES = ["Ice Grasp", "Spontaneous Combustion", "Open Wounds", "Living Bomb", "Blood Boil", "Illusion", "Dreamscape",
  "Soul Killer", "Severing", "Insanity", "Alter Memory", "Bewitch", "Beastmaster", "Gift of Chaos", "Hex of Decrepitude",
  "Wither Hex", "Dirge of Decay", "Aetherworm", "Soul's Secret Unleashed", "Lash of Submission", "Acquiescence", "Fall of the Mighty"];

describe("resistChar психосил по строке «Психотест … vs …»", () => {
  it.each(NAMES)("%s", name => {
    const doc = docs.find(d => d.name.split(" / ")[0].trim() === name);
    expect(doc, name).toBeTruthy();
    const m = JSON.stringify(doc.system).replace(/<[^>]+>/g, " ").match(/Психотест:?[^"]{0,40}?vss? (W|T|Inf)([+−–-]\d+)/);
    expect(m, name).toBeTruthy();
    expect(doc.system.resistChar).toBe(MAP[m[1]]);
    expect(doc.system.resistMod).toBe(Number(m[2].replace(/[−–]/, "-")));
  });
});

// core-5 п.10: свойства из строки профиля книги «Rng Dmg Pen Свойства».
describe("weaponProps психосил по профилю книги", () => {
  const props = name => docs.find(d => d.name.split(" / ")[0].trim() === name)?.system?.weaponProps ?? [];
  const keys = name => props(name).map(p => p.key).sort();
  it.each([
    ["Weight of the World", ["blast", "felling", "grav", "unseen"]],
    ["Scrapcode Curse", ["haywire"]],
    ["Befuddling Curse", ["hallucinogenic"]],
    ["Corona", ["blast", "flame", "linger"]],
    ["Riding Flame", ["flame"]],
    ["Bladestorm", ["independent"]],
    ["Storm Wings", ["arc"]],
    ["Infernal Claws", ["contained", "extreme"]]
  ])("%s", (name, want) => expect(keys(name)).toEqual(want));
  it("рейтинги: Blast(PR)/Felling(½PR▲) Тяжести Мира, Arc(7/2d10+PR), Extreme(9)", () => {
    const by = (n, k) => props(n).find(p => p.key === k);
    expect(by("Weight of the World", "blast").rating).toBe("PR");
    expect(by("Weight of the World", "felling").rating).toBe("ceil(PR/2)");
    expect(by("Corona", "blast").rating).toBe("ceil(PR/2)");
    expect(by("Storm Wings", "arc")).toMatchObject({ rating: 7, rating2: "2d10+PR" });
    expect(by("Infernal Claws", "extreme").rating).toBe(9);
  });
});
