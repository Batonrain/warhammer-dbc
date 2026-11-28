// test/apps/psy-power-grants.test.mjs
//
// core-6 6a: психосила выдаёт Черты, пока активна (поддержание), с рейтингом от
// эPR каста; выученная, но не применённая сила ничего не выдаёт; два хука
// манифестации подряд не задваивают выдачу. Берутся НАСТОЯЩИЕ документы пака:
// Нерушимая Плоть (Unnatural T (+PR)) и шаблон Черты Unnatural Toughness.

import "../support/foundry-stub.mjs";

import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { abs } from "../../tools/packs.mjs";
import { syncPsyPowerMechanics, hasLiveSyncedGrants } from "../../module/apps/mechanics.mjs";

const FLAG = "warhammer-dbc";
function findDoc(dir, prefix) {
  for (const e of fs.readdirSync(abs(dir), { withFileTypes: true, recursive: true })) {
    if (!e.isDirectory() && e.name.startsWith(prefix) && !(e.parentPath ?? e.path).includes("АЭЛЬДАРИ"))
      return JSON.parse(fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8"));
  }
  throw new Error(prefix);
}
const POWER = findDoc("packs-src/psychic-powers", "Inviolable_Flesh___");
const UT = findDoc("packs-src/traits", "Unnatural_Toughness___");

function makeActor() {
  const actor = new Actor();
  actor.system = { characteristics: {}, psyker: { rating: 2 } };
  const items = [];
  items.contents = items;
  items.get = id => items.find(i => i.id === id) ?? null;
  actor.items = items;
  let seq = 0;
  const wrap = d => ({ id: `g-${seq++}`, name: d.name, type: d.type, system: d.system ?? {}, flags: d.flags,
    effects: d.effects ?? [], getFlag: (_s, k) => d.flags?.[FLAG]?.[k] });
  actor.createEmbeddedDocuments = async (_t, docs) => {
    await new Promise(r => setTimeout(r, 1));   // как сервер: создание не мгновенно
    const made = docs.map(wrap); items.push(...made); return made;
  };
  actor.deleteEmbeddedDocuments = async (_t, ids) => {
    for (const id of ids) { const i = items.findIndex(x => x.id === id); if (i >= 0) items.splice(i, 1); }
    return ids;
  };
  actor.updateEmbeddedDocuments = async () => [];
  return actor;
}

function addPower(actor) {
  const state = { isSustained: false, sustainedEpr: null };
  const item = {
    id: "pow", uuid: "Actor.a.Item.pow", type: "psychicPower", name: POWER.name, parent: actor, effects: [],
    get system() { return { ...POWER.system, ...state }; },
    get flags() { return POWER.flags; },
    getFlag: (_s, k) => POWER.flags[FLAG]?.[k],
    async setFlag() {}, async unsetFlag() {},
    async createEmbeddedDocuments(_t, docs) { const m = docs.map((d, i) => ({ id: `fx${i}`, ...d,
      getFlag: (_s, k) => d.flags?.[FLAG]?.[k] })); item.effects.push(...m); return m; },
    async deleteEmbeddedDocuments(_t, ids) { item.effects = item.effects.filter(x => !ids.includes(x.id)); return ids; },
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
  globalThis.fromUuid = async uuid => uuid.endsWith(UT._id) ? { toObject: () => structuredClone(UT) } : null;
});
afterEach(() => { globalThis.fromUuid = prevFromUuid; });

describe("выдачи психосилы следуют за поддержанием и эPR каста", () => {
  it("сила ведётся живой синхронизацией — при изучении ничего не выдаётся разово", () => {
    expect(hasLiveSyncedGrants(addPower(makeActor()).item)).toBe(true);
  });

  it("не поддерживается — Черты нет; поддержали с эPR 4 — Unnatural T (4) с эффектом +4", async () => {
    const actor = makeActor();
    const { item, state } = addPower(actor);
    await syncPsyPowerMechanics(item);
    expect(traits(actor)).toHaveLength(0);
    Object.assign(state, { isSustained: true, sustainedEpr: 4 });
    await syncPsyPowerMechanics(item);
    expect(traits(actor)).toHaveLength(1);
    expect(traits(actor)[0].system.rating).toBe(4);
    const values = traits(actor)[0].effects.flatMap(e => (e.system?.changes ?? e.changes ?? []).map(c => Number(c.value)));
    expect(values).toContain(4);
  });

  it("два хука подряд (срок, затем эPR) — одна Черта по последнему эPR; сняли поддержание — Черты нет", async () => {
    const actor = makeActor();
    const { item, state } = addPower(actor);
    Object.assign(state, { isSustained: true, sustainedEpr: 3 });
    const a = syncPsyPowerMechanics(item);
    state.sustainedEpr = 6;
    const b = syncPsyPowerMechanics(item, { epr: true });
    await Promise.all([a, b]);
    expect(traits(actor)).toHaveLength(1);
    expect(traits(actor)[0].system.rating).toBe(6);
    state.isSustained = false;
    await syncPsyPowerMechanics(item);
    expect(traits(actor)).toHaveLength(0);
  });
});
