// test/data/cogitor-stages.test.mjs
// Когитор (core-13 п.10): «Machine – +1 +2 +3 +4 +5» по Стадиям — одноимённые
// Машины складываются, поэтому каждой Стадии по Machine (1); Стадия 4 —
// Regeneration (1) с тестом по I (Интеллект) или W.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { regenerationSource, regenerationIntWpChar } from "../../module/rules/rubric-sorcerer.mjs";
import "../support/foundry-stub.mjs";
import { isDiceRating } from "../../module/apps/mechanics.mjs";

const dir = "packs-src/talents/Элитные_архетипы/Когитор/";
const stage = n => JSON.parse(fs.readFileSync(dir + fs.readdirSync(dir).find(f => f.includes(`Stage_${n}_`)), "utf8"));
const traits = j => j.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).filter(e => e.kind === "trait");

describe("Когитор: Машина и Регенерация", () => {
  it("каждая Стадия 1–5 выдаёт Machine (1)", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const m = traits(stage(n)).filter(e => e.sourceName.startsWith("Machine"));
      expect(m, `Стадия ${n}`).toHaveLength(1);
      expect(m[0].rating).toBe("1");
    }
  });
  it("Стадия 4 — Regeneration (1)", () => {
    expect(traits(stage(4)).some(e => e.sourceName.startsWith("Regeneration") && e.rating === "1")).toBe(true);
  });
  it("тест регенерации Когитора — по большей из Int и WP", () => {
    const a = { system: { characteristics: { int: { total: 50 }, wp: { total: 40 }, t: { total: 30 } } },
      items: [{ type: "trait", name: "Regeneration / Регенерация (X)", system: { rating: 1 } },
              { type: "talent", name: "Cogitor Pact Stage 4 / Стадия Пакта 4 (Когитор)", system: {} }] };
    expect(regenerationSource(a)).toEqual({ rating: 1, test: "intwp" });
    expect(regenerationIntWpChar(a)).toBe("int");
  });
});

describe("Когитор, Стадия 5: Swarm (1d5)", () => {
  it("рейтинг — кубик, бросается при выдаче", () => {
    const e = traits(stage(5)).find(x => x.sourceName.startsWith("Swarm"));
    expect(e.rating).toBe("1d5");
    // Ревью core-13: регулярка кубика потеряла обратные слэши и не узнавала «1d5» —
    // Swarm выдавался с рейтингом 0. Проверяем сам распознаватель, не только строку пака.
    expect(isDiceRating(e.rating)).toBe(true);
  });
  it("распознаватель кубика: кубики да, формулы и числа — нет", () => {
    for (const r of ["1d5", "d10", "2d10+2", " 1d5 - 1 "]) expect(isDiceRating(r)).toBe(true);
    for (const r of ["3", "cor/2", "ceil(cor/2)", "", null]) expect(isDiceRating(r)).toBe(false);
  });
});

// core-13 п.8–9: добавки Стадий 3–4 к боевым формам Вампира и Ревенанта.
describe("формы Вампира и Ревенанта", () => {
  const dirV = "packs-src/talents/Элитные_архетипы/Вампир/";
  const dirR = "packs-src/talents/Элитные_архетипы/Ревенант/";
  const entries = (d, part) => JSON.parse(fs.readFileSync(d + fs.readdirSync(d).find(f => f.includes(part)), "utf8"))
    .flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);
  it("Вампир: Natural Armour (2) со Стадией 3, Daemonic Presence/Nimble/DNW 4 со Стадией 4 — только в форме", () => {
    const e = entries(dirV, "Stage_2");
    const na = e.find(x => x.id === "E9RaFzxiKadkinFX" /* vampStage3NA */);
    expect(na).toMatchObject({ rating: "2", when: { requireActivated: true, predicatesAll: { hasTalent: "Pact Stage 3" } } });
    expect(e.find(x => x.id === "5ucBPQQHEHKjVWtq" /* vampStage4DNW */).rating).toBe("4");
    expect(e.find(x => x.kind === "trait" && x.sourceName.startsWith("Deadly") && x.id !== "5ucBPQQHEHKjVWtq" /* vampStage4DNW */).when.predicatesAll).toEqual({ lacksTrait: ["Pact Stage 4"] });
  });
  it("Ревенант: Страх 1 в Грозной Форме со Стадией 3", () => {
    expect(entries(dirR, "Stage_2").find(x => x.id === "OgjnCpSBOF8ZAr46" /* revStage3Fear */))
      .toMatchObject({ rating: "1", when: { requireActivated: true, predicatesAll: { hasTalent: "Revenant Pact Stage 3" } } });
  });
});
