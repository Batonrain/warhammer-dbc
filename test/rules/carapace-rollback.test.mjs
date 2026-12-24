// test/rules/carapace-rollback.test.mjs
//
// Чёрный Панцирь: «После имплантации этого органа десантник «откатывает»
// уровень продвижения всех Характеристик на 1 шаг назад в расчете дальнейшей
// цены в Опыте». Орган — настоящий документ packs-src.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { CARAPACE_LEVELS_FLAG, initCarapaceRollback } from "../../module/rules/carapace-rollback.mjs";
import { charImpCost, recalcAllAdvanceCosts } from "../../module/sheets/tabs/advance.mjs";

const NS = "warhammer-dbc";
const DIR = "packs-src/implants/Импланты_Астартес";
const DOC = packDocById(DIR, /_([A-Za-z0-9]{16})\.json$/.exec(fs.readdirSync(DIR).find(f => f.includes("Black_Carapace")))[1]);

const get = (o, path) => path.split(".").reduce((c, k) => c?.[k], o);
const set = (o, path, v) => { const ks = path.split("."); ks.slice(0, -1).reduce((c, k) => (c[k] ??= {}), o)[ks.at(-1)] = v; return true; };

let hooks, saved;
beforeEach(() => {
  hooks = {};
  saved = { Hooks: globalThis.Hooks, get: foundry.utils.getProperty, set: foundry.utils.setProperty };
  globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
  Object.assign(foundry.utils, { getProperty: get, setProperty: set });
  initCarapaceRollback();
});
afterEach(() => {
  globalThis.Hooks = saved.Hooks;
  Object.assign(foundry.utils, { getProperty: saved.get, setProperty: saved.set });
});

/** Склонностей WS две — шаги по 100/250/500/750/1000. */
function actor(levels) {
  const a = { documentName: "Actor", items: [], updates: [],
    system: { aptitudes: ["ws", "offence"], experience: {}, skills: {}, groupSkills: {},
      characteristics: Object.fromEntries(Object.entries(levels).map(([k, improvement]) => [k, { improvement, grantedImp: "none" }])) },
    update: async d => { a.updates.push(d); }, updateEmbeddedDocuments: async () => {} };
  return a;
}
const organ = (parent, flags) => {
  const doc = { type: "implant", name: DOC.name, parent, flags: { [NS]: flags },
    updateSource: d => { for (const [k, v] of Object.entries(d)) set(doc, k, v); } };
  return doc;
};
/** Панцирь появился на листе установленным (операция Хирургеона). */
function implant(a, flags = { installed: true }) {
  const doc = organ(a, flags);
  hooks.preCreateItem(doc);
  a.items.push(doc);
  return doc;
}
/** Цена одного шага — с какого уровня на какой. */
const step = (a, from, to) => charImpCost(a, "ws", to) - charImpCost(a, "ws", from);

describe("Чёрный Панцирь: откат цены на шаг", () => {
  it("следующий шаг после операции стоит как предыдущий, дальше — тоже на шаг дешевле", () => {
    const plain = actor({ ws: "average" });
    const a = actor({ ws: "average" });
    implant(a);
    expect(step(a, "average", "trained")).toBe(step(plain, "simple", "average"));
    expect(step(a, "trained", "significant")).toBe(step(plain, "average", "trained"));
    expect(step(a, "significant", "expert")).toBe(step(plain, "trained", "significant"));
  });

  it("купленное до операции не дешевеет — и при полном пересчёте", async () => {
    const plain = actor({ ws: "average" });
    const a = actor({ ws: "average" });
    implant(a);
    expect(charImpCost(a, "ws", "average")).toBe(charImpCost(plain, "ws", "average"));
    await recalcAllAdvanceCosts(a);
    expect(a.updates[0]["system.characteristics.ws.cost"]).toBe(charImpCost(plain, "ws", "average"));
  });

  it("нетронутая Характеристика откатываться некуда — цены обычные", () => {
    const plain = actor({ ws: "none" });
    const a = actor({ ws: "none" });
    implant(a);
    expect(charImpCost(a, "ws", "expert")).toBe(charImpCost(plain, "ws", "expert"));
  });

  it("орган лежит неустановленным, потом его вживили: уровни берутся на момент операции", () => {
    const a = actor({ ws: "simple" });
    const doc = implant(a, {});
    expect(doc.flags[NS][CARAPACE_LEVELS_FLAG]).toBeUndefined();
    a.system.characteristics.ws.improvement = "trained";
    const changes = { flags: { [NS]: { installed: true } } };
    hooks.preUpdateItem(doc, changes);
    expect(changes.flags[NS][CARAPACE_LEVELS_FLAG]).toEqual({ ws: 3 });
  });

  it("посторонняя правка установленного органа уровни не переписывает", () => {
    const a = actor({ ws: "simple" });
    const doc = implant(a);
    a.system.characteristics.ws.improvement = "expert";
    const changes = { flags: { [NS]: { installed: true, disabled: false } } };
    hooks.preUpdateItem(doc, changes);
    expect(changes.flags[NS][CARAPACE_LEVELS_FLAG]).toBeUndefined();
  });

  it("орган от Геносемени при создании персонажа отката не даёт", () => {
    const doc = implant(actor({ ws: "simple" }), { installed: true, grantedByItem: "gene-seed" });
    expect(doc.flags[NS][CARAPACE_LEVELS_FLAG]).toBeUndefined();
  });

  it("другой имплант цену не трогает", () => {
    const a = actor({ ws: "average" });
    const doc = { ...organ(a, { installed: true }), name: "7. Преомнор / Preomnor" };
    hooks.preCreateItem(doc);
    expect(doc.flags[NS][CARAPACE_LEVELS_FLAG]).toBeUndefined();
  });

  it("строка книги на месте", () => {
    expect(fs.readFileSync("packs-src/books/core.json", "utf8")).toMatch(/откатывает.{1,3}\s*уровень продвижения всех Характеристик на 1 шаг назад в расчете дальнейшей цены в Опыте/);
  });
});
