// test/apps/archetype-free-powers.test.mjs
//
// Архетип даёт психосилы и техночудеса «на N опыта» бесплатно, а лист списывал
// за них опыт: выданная копия хранила цену компендиума, и статьи «На психосилы»
// и «На техночудеса» её складывали (t qcvh). Документы — настоящие: записи
// архетипов, силы из паков и пересчёт листа целиком.

import "../support/foundry-stub.mjs";

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../../module/apps/compendium-browser.mjs", async importOriginal => ({
  ...await importOriginal(), openCompendiumBrowser: vi.fn()
}));

import { openCompendiumBrowser } from "../../module/apps/compendium-browser.mjs";
import { applyMechEntry } from "../../module/apps/mechanics.mjs";
import { buildPackIndex, diffItemAgainstPack } from "../../module/apps/content-sync.mjs";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import { allPackDocuments, packDocuments } from "../support/pack-docs.mjs";

const NS = "warhammer-dbc";
const TYPE_BY_PACK = { "psychic-powers": "psychicPower", "tech-powers": "techPower" };
const SPENT = { psychicPower: "spentPsy", techPower: "spentTech" };

function* leavesOf(groups) {
  for (const g of groups ?? []) for (const e of g.entries ?? [])
    if (e.kind === "group") yield* leavesOf([e.group]); else yield e;
}

// Архетипы с выдачей «на N опыта» — из пака, а не списком: седьмой попадёт сюда сам.
const XP_GRANTS = allPackDocuments("archetypes").flatMap(({ doc }) =>
  [...leavesOf(doc.flags?.[NS]?.mechanics)]
    .filter(e => e.kind === "equipment" && e.equipBudgetMode === "xp")
    .map(entry => ({ name: doc.name, doc, entry, type: TYPE_BY_PACK[entry.equipCategoryPack] })));

const POWERS = Object.fromEntries(Object.entries(TYPE_BY_PACK).map(([pack, type]) =>
  [type, packDocuments(pack, type).slice(0, 2).map(({ doc }) => doc)]));
const uuidOf = doc => `Compendium.test.Item.${doc._id}`;

function makeActor() {
  const items = [];
  items.get = id => items.find(i => i.id === id) ?? null;
  const actor = {
    type: "character", name: "Чародей", items, getFlag: () => undefined, update: async () => {},
    system: new ACTOR_DATA_MODELS.character({}).toObject(),
    createEmbeddedDocuments: async (_t, docs) => {
      const made = docs.map((d, i) => ({ id: `it${items.length + i}`, ...structuredClone(d),
        getFlag: (s, k) => d.flags?.[s]?.[k] }));
      items.push(...made);
      return made;
    }
  };
  return actor;
}
const experienceOf = actor => {
  WarhammerActor.prototype.prepareDerivedData.call(actor);
  return actor.system.experience;
};
const sourceOf = doc => ({ id: "arch", name: doc.name, type: "archetype", system: doc.system, flags: doc.flags,
  getFlag: (s, k) => doc.flags?.[s]?.[k] });

let savedFromUuid;
beforeEach(() => {
  savedFromUuid = globalThis.fromUuid;
  const all = Object.values(POWERS).flat();
  globalThis.fromUuid = async uuid => {
    const doc = all.find(d => uuidOf(d) === uuid);
    return doc ? { ...doc, toObject: () => structuredClone(doc) } : null;
  };
});
afterEach(() => { globalThis.fromUuid = savedFromUuid; });

describe("силы, выданные архетипом «на N опыта», опыта не стоят", () => {
  it("в паке шесть таких архетипов: четыре с психосилами, два с техночудесами", () => {
    expect(XP_GRANTS.map(g => g.type).sort()).toEqual(
      ["psychicPower", "psychicPower", "psychicPower", "psychicPower", "techPower", "techPower"]);
  });

  it.each(XP_GRANTS)("$name: ни одна, ни две выданные силы не меняют «Потрачено»", async ({ doc, entry, type }) => {
    for (const picked of [POWERS[type].slice(0, 1), POWERS[type]]) {
      expect(picked.every(p => Number(p.system.cost) > 0)).toBe(true);   // иначе проверять нечего
      openCompendiumBrowser.mockResolvedValueOnce(picked.map(uuidOf));
      const actor = makeActor();
      await applyMechEntry(actor, entry, sourceOf(doc));
      expect(actor.items.map(i => i.name)).toEqual(picked.map(p => p.name));
      expect(actor.items.map(i => i.system.cost)).toEqual(picked.map(() => 0));
      const xp = experienceOf(actor);
      expect(xp[SPENT[type]]).toBe(0);
      expect(xp.spent).toBe(0);
    }
  });

  it.each(["psychicPower", "techPower"])("купленная игроком сила (%s) по-прежнему входит в сумму", async type => {
    const { doc, entry } = XP_GRANTS.find(g => g.type === type);
    const [free, bought] = POWERS[type];
    openCompendiumBrowser.mockResolvedValueOnce([uuidOf(free)]);
    const actor = makeActor();
    await applyMechEntry(actor, entry, sourceOf(doc));
    await actor.createEmbeddedDocuments("Item", [structuredClone(bought)]);
    expect(experienceOf(actor)[SPENT[type]]).toBe(Number(bought.system.cost));
  });
});

describe("«Обновить мир» не возвращает выданной силе книжную цену", () => {
  const [doc] = POWERS.psychicPower;
  const packDoc = { ...doc, uuid: uuidOf(doc) };
  const copy = flags => ({ id: "p", name: doc.name, type: doc.type, effects: doc.effects,
    system: { ...structuredClone(doc.system), cost: 0 }, flags: { ...doc.flags, [NS]: { ...doc.flags?.[NS], ...flags } } });
  const costRows = item => diffItemAgainstPack(item, buildPackIndex([packDoc]).byUuid.get(packDoc.uuid)).filter(d => d.path === "cost");

  it("цена 0 у выданной — не расхождение, у прочих строка остаётся", () => {
    expect(costRows(copy({ grantedByItem: "arch" }))).toEqual([]);
    expect(costRows(copy({}))).toHaveLength(1);
  });
});
