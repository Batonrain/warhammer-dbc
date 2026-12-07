// test/apps/implant-quality-swap-0512.test.mjs
//
// Импланты 05.12, проводка (находки ревью):
//  • смена Качества Встроенного Рефрактора меняет выданный щит: старый снят,
//    новый выдан; быстрые смены подряд не плодят дубли (очередь по предмету);
//  • карточка ЭМИ: Клеть Старца Таксиарха и заземлённый кокон Магнитоморфоза
//    вычитаются оба (rolled − 2 − 3), Best.Q заменяет −2 на −3.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { abs } from "../../tools/packs.mjs";
import { onItemQualityChanged, syncQualityEquipment } from "../../module/apps/mechanics.mjs";
import { _applyHaywire } from "../../module/combat/damage.mjs";
import { registerRuleSource, clearRuleSources } from "../../module/rules/sources.mjs";
import { CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_BEST_FLAG } from "../../module/rules/haywire-reduction.mjs";
import { MAGNETO_COCOON_FLAG } from "../../module/rules/malagra-talents.mjs";

const FLAG = "warhammer-dbc";
const readDir = dir => fs.readdirSync(abs(dir)).filter(f => f.endsWith(".json") && !f.startsWith("_"))
  .map(f => JSON.parse(fs.readFileSync(path.join(abs(dir), f), "utf8")));
const REFRACTOR = readDir("packs-src/implants/Адептус_Механикус/Кибернетика_Механикум/Прочее")
  .find(d => d._id === "Tz0o9t0KWZH3QjOV");
const SHIELDS = new Map(readDir("packs-src/shields/Технологический/Встроенные_в_импланты").map(d => [d._id, d]));

function makeActor() {
  const actor = new Actor();
  actor.system = { characteristics: {}, wounds: {}, conditions: {} };
  const items = [];
  items.contents = items;
  items.get = id => items.find(i => i.id === id) ?? null;
  actor.items = items;
  let seq = 0;
  const wrap = d => ({ id: `g-${seq++}`, name: d.name, type: d.type, system: d.system ?? {}, flags: d.flags,
    getFlag: (_s, k) => d.flags?.[FLAG]?.[k] });
  actor.createEmbeddedDocuments = async (_t, docs) => {
    await new Promise(r => setTimeout(r, 0)); // как настоящий сервер: между проверкой и созданием — пауза
    const made = docs.map(wrap); items.push(...made); return made;
  };
  actor.deleteEmbeddedDocuments = async (_t, ids) => {
    for (const id of ids) { const i = items.findIndex(x => x.id === id); if (i >= 0) items.splice(i, 1); }
    return ids;
  };
  return actor;
}

function addRefractor(actor, quality) {
  const state = { quality };
  const flagsOf = () => ({ ...REFRACTOR.flags[FLAG], installed: true });
  const item = {
    id: "refr", uuid: "Actor.a.Item.refr", type: "implant", name: REFRACTOR.name, parent: actor, effects: [],
    get system() { return { ...REFRACTOR.system, quality: state.quality }; },
    get flags() { return { [FLAG]: flagsOf() }; },
    getFlag: (_s, k) => flagsOf()[k],
    async setFlag() {}, async unsetFlag() {},
    async createEmbeddedDocuments() { return []; }, async deleteEmbeddedDocuments() { return []; },
    async updateEmbeddedDocuments() { return []; }
  };
  actor.items.push(item);
  return { item, state };
}
const shields = actor => actor.items.filter(i => i.type === "forcefield")
  .map(i => `${i.system.ratingMin}-${i.system.ratingMax}/${i.system.overloadThreshold}`);

const savedFromUuid = globalThis.fromUuid;
beforeEach(() => {
  globalThis.game.user = { isGM: true };
  globalThis.fromUuid = async uuid => {
    const d = SHIELDS.get(String(uuid).split(".").pop());
    return d ? { toObject: () => structuredClone(d) } : null;
  };
});
afterEach(() => { globalThis.fromUuid = savedFromUuid; });

describe("Встроенный Рефрактор: щит по Качеству", () => {
  it("Comm.Q 1-35/10; смена на Best.Q — щит 1-45/1, старый снят", async () => {
    const actor = makeActor();
    const { item, state } = addRefractor(actor, "common");
    await syncQualityEquipment(item);
    expect(shields(actor)).toEqual(["1-35/10"]);
    state.quality = "best";
    await onItemQualityChanged(item, { system: { quality: "best" } });
    expect(shields(actor)).toEqual(["1-45/1"]);
  });
  it("у самих щитов Качество обычное — книжная перегрузка не сдвигается второй раз", () => {
    for (const d of SHIELDS.values()) expect(d.system.quality, d.name).toBe("common");
  });
  it("три сверки подряд без ожидания — один щит", async () => {
    const actor = makeActor();
    const { item } = addRefractor(actor, "good");
    await Promise.all([syncQualityEquipment(item), syncQualityEquipment(item), syncQualityEquipment(item)]);
    expect(shields(actor)).toEqual(["1-40/5"]);
  });
});

describe("ЭМИ: Клеть Старца Таксиарха в карточке", () => {
  const cocoon = { disabled: false, flags: { [FLAG]: { [MAGNETO_COCOON_FLAG]: true } }, getFlag: (_s, k) => k === MAGNETO_COCOON_FLAG };
  const actorOf = (effects = []) => ({ name: "Т", items: [], effects, system: { characteristics: {}, movement: {} } });
  const grant = keys => registerRuleSource("test", () => [{ id: "t", when: {},
    effects: keys.map(k => ({ kind: "grantFlag", target: k })) }]);
  beforeEach(() => clearRuleSources());
  afterEach(() => clearRuleSources());

  it("Клеть и кокон: 7 − 2 − 3 = 2", async () => {
    grant([CAGE_TAXIARCH_FLAG, CAGE_TAXIARCH_BEST_FLAG]);
    const html = await _applyHaywire(actorOf([cocoon]), 3, "", 7);
    expect(html).toContain("− 2 (Магнитоморфоз)");
    expect(html).toContain("− 3 (Клеть Старца Таксиарха)");
    expect(html).toContain("= <b>2</b>");
  });
  it("одна Клеть съедает слабое поле: 2 − 2 — без эффекта", async () => {
    grant([CAGE_TAXIARCH_FLAG]);
    expect(await _applyHaywire(actorOf(), 3, "", 2)).toContain("без эффекта");
  });
});
