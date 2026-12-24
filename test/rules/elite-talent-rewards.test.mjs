// test/rules/elite-talent-rewards.test.mjs
//
// Награда за набор Талантов Элитного Архетипа: Присягнувшие Клинки (5+ →
// Unnatural WS, BS (+2)) и Иерарх (все → Unnatural F (+2)). Таланты —
// настоящие документы packs-src, числа сверены со строками книг.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import { ELITE_TALENT_REWARDS, eliteTalentUnnatural } from "../../module/rules/elite-talent-rewards.mjs";
import { unnaturalRating } from "../../module/rules/unnatural-characteristic.mjs";

const docs = ["aeldari-talents", "talents"].flatMap(p => allPackDocuments(p)).map(d => d.doc ?? d.data ?? d);
const talentsOf = set => docs.filter(d => d.type === "talent" && d.system?.specialization === set);
const BLADES = talentsOf("Элитный архетип: Присягнувшие Клинки");
const HIERARCH = talentsOf("Элитный архетип: Иерарх");
const OATH = BLADES.find(d => d.name.startsWith("The Unshakable Oath"));

/** Бонус Характеристики на листе (полный расчёт актора). */
function bonuses(list) {
  const source = new ACTOR_DATA_MODELS.character({}).toObject();
  for (const k of ["ws", "bs", "fel"]) source.characteristics[k].base = 40;
  const items = list.map((d, i) => ({ id: `i${i}`, name: d.name, type: d.type, system: d.system, flags: d.flags ?? {}, getFlag: () => undefined }));
  items.get = () => null;
  const actor = { id: "a1", name: "Корсар", type: "character", items, overrides: {},
    _source: { system: source }, system: structuredClone(source), getFlag: () => undefined, update: async () => {} };
  Object.setPrototypeOf(actor, WarhammerActor.prototype);
  actor.prepareBaseData();
  actor.prepareDerivedData();
  const c = actor.system.characteristics;
  return { ws: c.ws.bonus, bs: c.bs.bonus, fel: c.fel.bonus };
}

describe("Присягнувшие Клинки: пять Талантов", () => {
  it("четыре Таланта не дают ничего, пять дают +2 к Бонусу WS и BS", () => {
    const base = bonuses([]);
    expect(bonuses(BLADES.slice(0, 4))).toEqual(base);
    expect(bonuses(BLADES.slice(0, 5))).toEqual({ ...base, ws: base.ws + 2, bs: base.bs + 2 });
  });

  it("второе взятие Незыблемой Клятвы — ещё один Талант набора", () => {
    const four = [OATH, ...BLADES.filter(d => d !== OATH).slice(0, 3)];
    expect(eliteTalentUnnatural(four)).toEqual({});
    expect(eliteTalentUnnatural([...four, OATH])).toEqual({ ws: 2, bs: 2 });
  });

  it("складывается с Трейтом (+2) архетипа и даёт Успехи", () => {
    const trait = { type: "trait", name: "Unnatural WS (+2) / Сверхъест. WS", system: { effects: { charBonuses: [{ stat: "ws", value: 2 }] } } };
    const items = [trait, ...BLADES.slice(0, 5)];
    expect(unnaturalRating({ items }, "ws")).toBe(4);
    expect(unnaturalRating({ items }, "bs")).toBe(2);
    expect(unnaturalRating({ items }, "s")).toBe(0);
  });
});

describe("Иерарх: все Таланты", () => {
  it("без одного — ничего, все — +2 к Бонусу F", () => {
    const base = bonuses([]);
    expect(bonuses(HIERARCH.slice(1))).toEqual(base);
    expect(bonuses(HIERARCH)).toEqual({ ...base, fel: base.fel + 2 });
  });

  it("два экземпляра одного Таланта за два разных не считаются", () => {
    expect(eliteTalentUnnatural([...HIERARCH.slice(1), HIERARCH[1]])).toEqual({});
  });
});

describe("Числа таблицы — из книг и пака", () => {
  it("«все таланты» Иерарха — столько, сколько их в компендиуме", () => {
    expect(ELITE_TALENT_REWARDS.find(r => r.distinct).need).toBe(HIERARCH.length);
  });

  it.each([
    ["aeldari.json", /Взяв пять или более талантов этого Элитного Архетипа, Персонаж получает Unnatural WS, BS \(\+2\)/],
    ["aeldari-branches.json", /Взяв все таланты, Иерарх получает Unnatural F \(\+2\)/]
  ])("строка книги %s на месте", (file, re) => {
    expect(fs.readFileSync(`packs-src/books/${file}`, "utf8")).toMatch(re);
  });
});
