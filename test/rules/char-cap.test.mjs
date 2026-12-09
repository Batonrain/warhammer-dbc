// test/rules/char-cap.test.mjs
// Потолок Характеристик 100 и буфер (core-12-m п.2, вопрос 31): «За
// исключением Inf, Характеристики не могут превышать 100… но «излишки» могут
// сохраняться как буфер против урона в эту Характеристику».
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";

function derived(edit) {
  const system = new ACTOR_DATA_MODELS.character({}).toObject();
  edit(system);
  const list = [];
  list.get = () => null;
  const actor = { type: "character", name: "Силач", system, items: list, getFlag: () => undefined };
  WarhammerActor.prototype.prepareDerivedData.call(actor);
  return system.characteristics;
}

describe("потолок 100", () => {
  it("S 105 → 100, буфер 5, Бонус 10", () => {
    const c = derived(s => { s.characteristics.s.base = 95; s.characteristics.s.advance = 10; });
    expect(c.s.total).toBe(100);
    expect(c.s.overflow).toBe(5);
    expect(c.s.bonus).toBe(10);
  });
  it("урон 3 сначала съедает буфер — S остаётся 100", () => {
    const c = derived(s => { s.characteristics.s.base = 95; s.characteristics.s.advance = 10; s.charLoss.s = 3; });
    expect(c.s.total).toBe(100);
    expect(c.s.overflow).toBe(2);
  });
  it("урон больше буфера — ниже 100", () => {
    const c = derived(s => { s.characteristics.s.base = 95; s.characteristics.s.advance = 10; s.charLoss.s = 8; });
    expect(c.s.total).toBe(97);
    expect(c.s.overflow).toBe(0);
  });
  it("Inf не ограничено", () => {
    const c = derived(s => { s.characteristics.inf.base = 130; });
    expect(c.inf.total).toBe(130);
  });
});

// Ревью core-12: урон по Характеристике с буфером — чат и смерть по сырому значению.
import { applyCharDamage } from "../../module/combat/char-damage.mjs";
describe("урон в Характеристику с буфером", () => {
  const holder = (total, overflow) => ({ name: "Силач", type: "character", items: [], effects: [],
    system: { characteristics: { t: { total, overflow }, s: { total, overflow } }, charLoss: {}, charLossPortions: [] },
    getFlag: () => undefined, setFlag: async () => {}, update: async () => {} });
  it("S 100 (сырое 105), урон 3 → в чат «100 → 100»", async () => {
    const r = await applyCharDamage(holder(100, 5), "s", 3);
    expect([r.before, r.after]).toEqual([100, 100]);
  });
  it("T 100 (сырое 130), урон 100 — не смерть", async () => {
    const r = await applyCharDamage(holder(100, 30), "t", 100);
    expect(r.after).toBe(30);
    expect(r.died).toBe(false);
  });
});
