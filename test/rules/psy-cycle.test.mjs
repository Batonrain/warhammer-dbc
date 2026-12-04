// test/rules/psy-cycle.test.mjs
//
// Цикл (X) (книга стр. 289, core-5 п.7в): «При её манифестации с эPR X+,
// псайкер может выбрать не уменьшать свой тPR на поддержание этой психосилы.
// Он может поддерживать не больше ½I.b (окр.▲) психосил „бесплатно“».
// Выбор выгоден всегда — система берёт его сама (меньше ручного счёта).

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { cycleFreePowers, cycleFreeCost } from "../../module/rules/psy-cycle.mjs";

const pw = (id, cycle, epr, { on = true, cost = 1 } = {}) =>
  ({ id, type: "psychicPower", name: id, flags: {}, system: { cycle, isSustained: on, sustainedEpr: epr, sustainCost: cost } });
const actor = (items, ib = 3) => ({ items, system: { characteristics: { int: { bonus: ib } } } });

describe("Цикл (X)", () => {
  it("бесплатно, только если эPR каста ≥ X и сила поддерживается", () => {
    expect(cycleFreePowers(actor([pw("a", 5, 5)])).map(p => p.id)).toEqual(["a"]);
    expect(cycleFreePowers(actor([pw("a", 5, 4)]))).toEqual([]);
    expect(cycleFreePowers(actor([pw("a", 5, 6, { on: false })]))).toEqual([]);
    expect(cycleFreePowers(actor([pw("a", 0, 9)]))).toEqual([]);
  });
  it("лимит ½I.b (окр.▲): I.b 3 → 2 силы", () => {
    const a = actor([pw("a", 1, 5), pw("b", 1, 5), pw("c", 1, 5)], 3);
    expect(cycleFreePowers(a)).toHaveLength(2);
    expect(cycleFreeCost(a)).toBe(2);
  });
});

describe("данные: поле cycle у сил с «Цикл (X)» в тексте", () => {
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : f.endsWith(".json") && files.push(p); } })("packs-src/psychic-powers");
  const docs = files.map(f => JSON.parse(fs.readFileSync(f, "utf8"))).filter(d => d.type === "psychicPower");
  it("у каждой силы с «Цикл (X)» в описании cycle = X", () => {
    const wrong = [];
    for (const d of docs) {
      const m = JSON.stringify(d.system).match(/Цикл \((\d+)\)/);
      if (m && Number(d.system.cycle) !== Number(m[1])) wrong.push(d.name);
    }
    expect(wrong).toEqual([]);
    expect(docs.filter(d => Number(d.system.cycle) > 0).length).toBeGreaterThanOrEqual(48);
  });
});

// Sahara cor-b-0: Рана в Реальности при Cor.b 0 — бесплатных сил ноль, помеченная сила
// платная и остаётся в Цикле (книга стр. 97: «не более Cor.b бесплатных психосил»).
describe("Цикл и Рана в Реальности", () => {
  const wound = { type: "talent", name: "Wound In Reality / Рана в Реальности" };
  const flagged = (id) => ({ ...pw(id, 1, 5), flags: { "warhammer-dbc": { woundFree: true } } });
  it("Cor.b 0: помеченная сила остаётся в Цикле", () => {
    const a = actor([wound, pw("p", 0, 0, { cost: 3 }), flagged("w")]);
    a.system.corruptionBonus = 0;
    expect(cycleFreePowers(a).map(p => p.id)).toEqual(["w"]);
  });
  it("Cor.b 1: сила бесплатна по Ране и из Цикла выпадает", () => {
    const a = actor([wound, pw("p", 0, 0, { cost: 3 }), flagged("w")]);
    a.system.corruptionBonus = 1;
    expect(cycleFreePowers(a)).toEqual([]);
  });
});
