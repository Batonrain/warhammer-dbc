// test/apps/gear-live-trait-grants.test.mjs
//
// Снаряжение С-2 (справка «Снаряжение»): носимое/включаемое снаряжение выдаёт Черту, пока надето и включено, —
// живая синхронизация (syncLiveGrants), как у психосил и техночудес. Берутся НАСТОЯЩИЕ документы пака:
// Фото-Визор (Dark Sight, включаемый) и Прыжковый Ранец (Flyer (12)).

import "../support/foundry-stub.mjs";

import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { abs } from "../../tools/packs.mjs";
import { syncLiveGrants, hasLiveSyncedGrants } from "../../module/apps/mechanics.mjs";

const FLAG = "warhammer-dbc";
function findDoc(dir, prefix) {
  for (const e of fs.readdirSync(abs(dir), { withFileTypes: true, recursive: true })) {
    if (!e.isDirectory() && e.name.startsWith(prefix)) return JSON.parse(fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8"));
  }
  throw new Error(prefix);
}
const VISOR = findDoc("packs-src/gear", "Photo_Visor___");
const JUMP = findDoc("packs-src/gear", "Jump_Pack___");
const TRAITS = [findDoc("packs-src/traits", "Dark_Sight___"), findDoc("packs-src/traits", "Flyer___")];

function makeActor() {
  const actor = new Actor();
  actor.system = { characteristics: {} };
  const items = [];
  items.contents = items;
  items.get = id => items.find(i => i.id === id) ?? null;
  actor.items = items;
  let seq = 0;
  const wrap = d => ({ id: `g-${seq++}`, name: d.name, type: d.type, system: d.system ?? {}, flags: d.flags,
    effects: d.effects ?? [], getFlag: (_s, k) => d.flags?.[FLAG]?.[k] });
  actor.createEmbeddedDocuments = async (_t, docs) => { const made = docs.map(wrap); items.push(...made); return made; };
  actor.deleteEmbeddedDocuments = async (_t, ids) => {
    for (const id of ids) { const i = items.findIndex(x => x.id === id); if (i >= 0) items.splice(i, 1); }
    return ids;
  };
  actor.updateEmbeddedDocuments = async () => [];
  return actor;
}

function addGear(actor, doc, id) {
  const state = { equipped: false, active: false };
  const item = {
    id, uuid: `Actor.a.Item.${id}`, type: "gear", name: doc.name, parent: actor, effects: [],
    get system() { return { ...doc.system, ...state }; },
    get flags() { return doc.flags; },
    getFlag: (_s, k) => doc.flags[FLAG]?.[k],
    async setFlag() {}, async unsetFlag() {},
    async createEmbeddedDocuments(_t, docs) { return docs; },
    async deleteEmbeddedDocuments(_t, ids) { return ids; },
    async updateEmbeddedDocuments() { return []; }
  };
  actor.items.push(item);
  return { item, state };
}

const traits = actor => actor.items.filter(i => i.type === "trait");
let prevFromUuid;
beforeEach(() => {
  globalThis.game.user = { isGM: true };
  globalThis.game.packs = new Map();
  prevFromUuid = globalThis.fromUuid;
  globalThis.fromUuid = async uuid => {
    const t = TRAITS.find(x => uuid.endsWith(x._id));
    return t ? { toObject: () => structuredClone(t) } : null;
  };
});
afterEach(() => { globalThis.fromUuid = prevFromUuid; });

describe("Снаряжение С-2: Черта, пока надето и включено", () => {
  it("носимое снаряжение с выдачей Черты — живое; без ношения и тумблера — нет", () => {
    const actor = makeActor();
    expect(hasLiveSyncedGrants(addGear(actor, VISOR, "v").item)).toBe(true);
    const plain = { ...VISOR, system: { ...VISOR.system, worn: "", activatable: false } };
    expect(hasLiveSyncedGrants(addGear(actor, plain, "p").item)).toBe(false);
  });

  it("Фото-Визор: надет и выключен — нет; включён — Dark Sight; снят — снова нет", async () => {
    const actor = makeActor();
    const { item, state } = addGear(actor, VISOR, "v");
    state.equipped = true;
    await syncLiveGrants(item);
    expect(traits(actor)).toHaveLength(0);
    state.active = true;
    await syncLiveGrants(item);
    expect(traits(actor).map(t => t.name)).toEqual([TRAITS[0].name]);
    state.equipped = false;
    await syncLiveGrants(item);
    expect(traits(actor)).toHaveLength(0);
  });

  it("Прыжковый Ранец: надет — Flyer (12)", async () => {
    const actor = makeActor();
    const { item, state } = addGear(actor, JUMP, "j");
    state.equipped = true;
    await syncLiveGrants(item);
    expect(traits(actor)).toHaveLength(1);
    expect(traits(actor)[0].system.rating).toBe(12);
  });
});
