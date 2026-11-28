// test/apps/tech-power-grants.test.mjs
//
// core-7 п.6, Маглев: техночудо выдаёт Черты, пока оно в Процессах, — тот же
// живой путь, что у психосил (syncPsyPowerMechanics). Берутся НАСТОЯЩИЕ
// документы пака: Маглев Милость (Hoverer (I.b×2)) и шаблон Черты Hoverer.

import "../support/foundry-stub.mjs";

import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { abs } from "../../tools/packs.mjs";
import { syncPsyPowerMechanics, hasLiveSyncedGrants } from "../../module/apps/mechanics.mjs";

const FLAG = "warhammer-dbc";
function findDoc(dir, prefix) {
  for (const e of fs.readdirSync(abs(dir), { withFileTypes: true, recursive: true })) {
    if (!e.isDirectory() && e.name.startsWith(prefix)) return JSON.parse(fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8"));
  }
  throw new Error(prefix);
}
const GRACE = findDoc("packs-src/tech-powers", "Maglev_Grace___");
const HOVERER = findDoc("packs-src/traits", "Hoverer___Парящий__X__");

function makeActor() {
  const actor = new Actor();
  actor.system = { characteristics: { int: { total: 45, bonus: 4 } } };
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

function addMiracle(actor) {
  const state = { sustained: false };
  const item = {
    id: "mir", uuid: "Actor.a.Item.mir", type: "techPower", name: GRACE.name, parent: actor, effects: [],
    get system() { return { ...GRACE.system, ...state }; },
    get flags() { return GRACE.flags; },
    getFlag: (_s, k) => GRACE.flags[FLAG]?.[k],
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
  globalThis.fromUuid = async uuid => uuid.endsWith(HOVERER._id) ? { toObject: () => structuredClone(HOVERER) } : null;
});
afterEach(() => { globalThis.fromUuid = prevFromUuid; });

describe("Маглев Милость: Hoverer (I.b×2), пока чудо в Процессах", () => {
  it("техночудо ведётся живой синхронизацией — при изучении ничего не выдаётся", () => {
    expect(hasLiveSyncedGrants(addMiracle(makeActor()).item)).toBe(true);
  });

  it("не в Процессах — Черты нет; встало — Hoverer (8); вышло — снова нет", async () => {
    const actor = makeActor();
    const { item, state } = addMiracle(actor);
    await syncPsyPowerMechanics(item);
    expect(traits(actor)).toHaveLength(0);
    state.sustained = true;
    await syncPsyPowerMechanics(item);
    expect(traits(actor)).toHaveLength(1);
    expect(traits(actor)[0].system.rating).toBe(8);
    state.sustained = false;
    await syncPsyPowerMechanics(item);
    expect(traits(actor)).toHaveLength(0);
  });
});
