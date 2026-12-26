// Аудит 25.12, баг 1: бонусы-формулы считались один раз при выдаче — набранная Порча или
// вкачанная характеристика их не меняли. refreshActorFormulaMechanics (зов — warhammer-dbc.mjs,
// updateActor при смене Порчи/характеристик/PR) пересверяет эффекты и рейтинги выданных Черт.
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { refreshActorFormulaMechanics, formulaInputsChanged, isLiveFormula, syncMechanicsEffects }
  from "../../module/apps/mechanics.mjs";

const FLAG = "warhammer-dbc";
const andGroup = (...entries) => ({ id: "g1", operator: "AND", entries });

function setup({ mechanics, corruptionBonus = 2, extraItems = [] }) {
  const actor = new Actor();
  actor.system = { characteristics: { ag: { bonus: 3 } }, corruptionBonus };
  let seq = 0;
  const own = { mechanics };
  const item = {
    id: "src", uuid: "Actor.a.Item.src", type: "mutation", name: "Дар", img: "", system: {}, parent: actor, effects: [],
    getFlag: (_s, k) => own[k], setFlag: async (_s, k, v) => { own[k] = v; }, unsetFlag: async () => {}, update: async () => item,
    createEmbeddedDocuments: async (_t, docs) => { const made = docs.map(d => ({ id: `fx-${seq++}`, name: d.name, system: d.system, getFlag: (_s, k) => d.flags?.[FLAG]?.[k] })); item.effects.push(...made); return made; },
    deleteEmbeddedDocuments: async (_t, ids) => { item.effects = item.effects.filter(f => !ids.includes(f.id)); return ids; }
  };
  const items = [item, ...extraItems];
  actor.items = items;
  actor.items.get = id => items.find(i => i.id === id);
  actor.items.contents = items;
  actor.deleted = [];
  actor.deleteEmbeddedDocuments = async (_t, ids) => { actor.deleted.push(...ids); for (const id of ids) items.splice(items.findIndex(i => i.id === id), 1); return ids; };
  actor.createEmbeddedDocuments = async (_t, docs) => { const made = docs.map(d => ({ ...d, id: `new-${seq++}`, getFlag: (_s, k) => d.flags?.[FLAG]?.[k] })); items.push(...made); return made; };
  return { actor, item, items };
}

beforeEach(() => { globalThis.game.user = { isGM: true }; globalThis.game.packs = new Map(); });

describe("пересчёт формул при смене актора", () => {
  it("какие изменения актора будят пересчёт", () => {
    expect(formulaInputsChanged({ system: { corruption: { value: 20 } } })).toBe(true);
    expect(formulaInputsChanged({ system: { characteristics: { s: { advance: 5 } } } })).toBe(true);
    expect(formulaInputsChanged({ system: { wounds: { value: 3 } } })).toBe(false);
    expect(isLiveFormula("ceil(cor/2)")).toBe(true);
    expect(isLiveFormula("3")).toBe(false);
    expect(isLiveFormula("1d5")).toBe(false);
  });

  it("эффект «+Cor.b» к A следует за Порчей", async () => {
    const { actor, item } = setup({ mechanics: [andGroup({ id: "e1", kind: "characteristic", charKey: "ag", field: "bonus", op: "add", value: "cor", when: null })] });
    await syncMechanicsEffects(item);
    expect(item.effects[0].system.changes[0].value).toBe(2);
    actor.system.corruptionBonus = 4;
    await refreshActorFormulaMechanics(actor);
    expect(item.effects[0].system.changes[0].value).toBe(4);
  });

  it("броня «½Cor.b» (Возвышенные Латы) следует за Порчей", async () => {
    const { actor, item } = setup({ corruptionBonus: 2, mechanics: [andGroup({ id: "e1", kind: "armour", armourLocation: "all", op: "add", armourValue: "ceil(cor/2)", when: null })] });
    await syncMechanicsEffects(item);
    const before = JSON.stringify(item.effects.map(f => f.system));
    actor.system.corruptionBonus = 6;
    await refreshActorFormulaMechanics(actor);
    expect(JSON.stringify(item.effects.map(f => f.system))).not.toBe(before);
    expect(JSON.stringify(item.effects.map(f => f.system))).toContain("3");
  });

  it("выданная Черта «(½Cor.b)» меняет рейтинг на месте: id и выбор атак (integralChosen) целы", async () => {
    const granted = { id: "tr1", type: "trait", name: "Natural Weapons", system: { rating: 1 },
      flags: { [FLAG]: { grantedByItem: "src", abilityEntryId: "e1", ratingFormula: "ceil(cor/2)", integralChosen: ["bite"] } } };
    granted.getFlag = (_s, k) => granted.flags[FLAG][k];
    granted.toObject = () => structuredClone({ system: granted.system, effects: [] });
    granted.update = async d => { granted.system = { ...granted.system, ...d.system }; };
    const { actor, items } = setup({ corruptionBonus: 6, extraItems: [granted], mechanics: [andGroup({ id: "e1", kind: "trait",
      sourceUuid: "Compendium.warhammer-dbc.traits.Item.abc123", sourceName: "Natural Weapons", rating: "ceil(cor/2)", when: null })] });
    // Две смены Порчи подряд — проходы в очереди, не падают.
    await Promise.all([refreshActorFormulaMechanics(actor), refreshActorFormulaMechanics(actor)]);
    expect(actor.deleted).toEqual([]);
    const t = items.find(i => i.id === "tr1");
    expect(t.system.rating).toBe(3);
    expect(t.flags[FLAG].integralChosen).toEqual(["bite"]);
  });
});

// Риск 2 аудита 25.12: пересчёт по эффектам/предметам — только когда входы формул сменились.
import { refreshFormulasOnInputChange, formulaInputSignature } from "../../module/apps/mechanics.mjs";
describe("пересчёт формул от эффектов и предметов", () => {
  const charEntry = () => andGroup({ id: "e1", kind: "characteristic", charKey: "ag", field: "bonus", op: "add", value: "cor", when: null });
  it("эффект выключен или предмет снят: Cor.b сменился — эффект следует; повтор без смены — без прохода", async () => {
    const { actor, item } = setup({ mechanics: [charEntry()] });
    await syncMechanicsEffects(item);
    await refreshFormulasOnInputChange(actor);
    actor.system.corruptionBonus = 5;
    await refreshFormulasOnInputChange(actor);
    expect(item.effects[0].system.changes[0].value).toBe(5);
    // Ручная правка эффекта не перезаписывается, пока входы те же: так собственные записи не зацикливают хук.
    item.effects[0].system.changes[0].value = 99;
    await refreshFormulasOnInputChange(actor);
    expect(item.effects[0].system.changes[0].value).toBe(99);
  });
  it("формула от собственного результата не крутится вечно: стоп с предупреждением (приёмка #611)", async () => {
    const { actor, item } = setup({ mechanics: [charEntry()] });
    await syncMechanicsEffects(item);
    const warned = []; const old = globalThis.ui.notifications.warn;
    globalThis.ui.notifications.warn = t => warned.push(t);
    // Хук эффекта зовёт пересчёт снова, а входы каждый раз новые — как «Бонус S» = S.b.
    for (let i = 10; i < 60; i++) { actor.system.corruptionBonus = i; await refreshFormulasOnInputChange(actor); }
    globalThis.ui.notifications.warn = old;
    expect(item.effects[0].system.changes[0].value).toBe(19);   // десять проходов — и всё
    expect(warned).toHaveLength(1);
  });
  it("характеристика несвязанного токена тоже в отпечатке", () => {
    const a = { system: { corruptionBonus: 1, characteristics: { s: { total: 30, bonus: 3 } } } };
    const before = formulaInputSignature(a);
    a.system.characteristics.s = { total: 40, bonus: 4 };
    expect(formulaInputSignature(a)).not.toBe(before);
  });
  it("не актор (предмет в мире) — ничего", () => {
    expect(refreshFormulasOnInputChange(null)).toBeUndefined();
    expect(refreshFormulasOnInputChange({ items: [] })).toBeUndefined();
  });
});
