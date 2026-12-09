// Аудит 32: Архимаг, Foundry-обвязка (combat/archmagus.mjs) — ветки, которые
// пишут в актора: Мастерство Формы меняет мутацию, Савант обнуляет цену силы,
// Зеркальная Душа переносит поддержание, Экземптус дописывает фокус.
// Карточки, тесты и диалоги подменены — проверяется, ЧТО и КОГДА пишется.
import { describe, it, expect, vi, beforeEach } from "vitest";
import "../support/foundry-stub.mjs";

const ask = { select: [], confirm: true, checks: [], number: 1 };
const test = { success: true, deg: 1 };
const spend = { infamy: true, reaction: true };

vi.mock("../../module/combat/psyker-elite-common.mjs", () => ({
  eliteTest: vi.fn(async () => ({ ...test })),
  askNumber: vi.fn(async () => ask.number),
  askSelect: vi.fn(async () => ask.select.shift()),
  askChecks: vi.fn(async () => ask.checks),
  askConfirm: vi.fn(async () => ask.confirm),
  infoCard: vi.fn(async () => {}),
  actorsDistance: vi.fn(() => 0),
  targetedActors: vi.fn(() => [])
}));
vi.mock("../../module/combat/capability-cost.mjs", () => ({ spendCapabilityCost: vi.fn(async () => spend.infamy) }));
vi.mock("../../module/combat/action-economy.mjs", () => ({ spendReaction: vi.fn(async () => spend.reaction) }));
vi.mock("../../module/apps/game-session.mjs", () => ({
  isRoundCapabilityAvailable: vi.fn(() => true), markRoundCapabilityUsed: vi.fn(async () => {})
}));
vi.mock("../../module/combat/psyker-elite-hooks-state.mjs", () => ({ setPendingManifest: vi.fn(async () => {}) }));
vi.mock("../../module/constants/mutations.mjs", () => ({
  mutationByRoll: () => "Rolled / Выпавшая", mutationCatalog: () => ({ common: [] }),
  mutationItemData: async name => ({ name, type: "mutation", _id: "x", folder: "f" })
}));

const { useMasteryOfForm, useSavantImmaterial, useMirrorSoul, useExemptus } = await import("../../module/combat/archmagus.mjs");

const NS = "warhammer-dbc";
function item(id, type, name, { system = {}, flags = {} } = {}) {
  const it = { id, type, name, system, flags: { [NS]: { ...flags } },
    getFlag: (_ns, k) => it.flags[NS][k],
    update: vi.fn(async d => { for (const [k, v] of Object.entries(d)) foundry.utils.setProperty(it, k, v); }) };
  return it;
}
function actor(items, system = {}) {
  const log = [];
  const list = [...items];
  const a = {
    name: "Архимаг", system, log,
    items: Object.assign(list, { get: id => list.find(i => i.id === id) }),
    getFlag: () => undefined, setFlag: vi.fn(async () => {}),
    update: vi.fn(async d => { log.push(["update", d]); }),
    createEmbeddedDocuments: vi.fn(async (_t, d) => { log.push(["create", d]); }),
    deleteEmbeddedDocuments: vi.fn(async (_t, ids) => { log.push(["delete", ids]); }),
    updateEmbeddedDocuments: vi.fn(async (_t, d) => { log.push(["updateItems", d]); })
  };
  return a;
}

beforeEach(() => {
  ask.select = []; ask.confirm = true; ask.checks = []; ask.number = 1;
  Object.assign(test, { success: true, deg: 1 });
  Object.assign(spend, { infamy: true, reaction: true });
  globalThis.Roll = class { constructor() {} async evaluate() { this.total = 42; return this; } };
  globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn() } };
});

describe("Мастерство Формы", () => {
  const trait = () => item("t", "trait", "Mastery of Form / Мастерство Формы");
  it("успех: новая мутация создаётся ДО снятия старой (сбой создания не оставит без мутации)", async () => {
    const a = actor([trait(), item("m1", "mutation", "Old / Старая")]);
    ask.select = ["m1"];
    await useMasteryOfForm(a);
    expect(a.log.map(([k]) => k)).toEqual(["create", "delete"]);
    expect(a.log[0][1][0]).toEqual({ name: "Rolled / Выпавшая", type: "mutation" });   // без _id и папки
    expect(a.log[1][1]).toEqual(["m1"]);
  });
  it("провал теста — мутация остаётся; нет Очка — тест не бросается", async () => {
    const a = actor([trait(), item("m1", "mutation", "Old / Старая")]);
    test.success = false; ask.select = ["m1"];
    await useMasteryOfForm(a);
    expect(a.log).toEqual([]);
    spend.infamy = false; test.success = true; ask.select = ["m1"];
    await useMasteryOfForm(a);
    expect(a.log).toEqual([]);
  });
});

describe("Савант Имматериал", () => {
  it("бесплатная сила: цена 0 и пометка, откуда; дороже половины — не предлагается", async () => {
    const first = item("p1", "psychicPower", "Smite / Кара", { system: { cost: 400 } });
    const cheap = item("p2", "psychicPower", "Fear / Страх", { system: { cost: 200 } });
    const dear = item("p3", "psychicPower", "Dominate / Господство", { system: { cost: 300 } });
    const a = actor([item("t", "talent", "Savant Immaterial / Савант Имматериал"), first, cheap, dear]);
    const { askSelect } = await import("../../module/combat/psyker-elite-common.mjs");
    ask.select = ["p1", "p2"];
    await useSavantImmaterial(a);
    const offered = askSelect.mock.calls.at(-1)[2].map(o => o.value);
    expect(offered).toEqual(["p2"]);
    expect(cheap.update).toHaveBeenCalledWith({ "system.cost": 0, [`flags.${NS}.savantFreeOf`]: "p1" });
    expect(dear.update).not.toHaveBeenCalled();
  });
});

describe("Зеркальная Душа", () => {
  it("все поддерживаемые на себе — уходят на копию одним обновлением", async () => {
    const s1 = item("s1", "psychicPower", "A / А", { system: { isSustained: true } });
    const s2 = item("s2", "psychicPower", "B / Б", { system: { isSustained: true } });
    const idle = item("s3", "psychicPower", "C / В", { system: { isSustained: false } });
    const a = actor([item("t", "talent", "Mirror Soul / Зеркальная Душа"), s1, s2, idle]);
    await useMirrorSoul(a);
    expect(a.log).toEqual([["updateItems", [
      { _id: "s1", [`flags.${NS}.mirrorSoul`]: true }, { _id: "s2", [`flags.${NS}.mirrorSoul`]: true }]]]);
  });
  it("часть на копии и выбор «с копии на себя» — возвращаются только те, что на копии", async () => {
    const s1 = item("s1", "psychicPower", "A / А", { system: { isSustained: true }, flags: { mirrorSoul: true } });
    const s2 = item("s2", "psychicPower", "B / Б", { system: { isSustained: true } });
    const a = actor([item("t", "talent", "Mirror Soul / Зеркальная Душа"), s1, s2]);
    ask.confirm = false;
    await useMirrorSoul(a);
    expect(a.log).toEqual([["updateItems", [{ _id: "s1", [`flags.${NS}.mirrorSoul`]: false }]]]);
  });
});

describe("Экземптус", () => {
  it("успех дописывает фокус к имеющимся; без Реакции ничего не пишет", async () => {
    const a = actor([item("t", "talent", "Exemptus / Экземптус")], { psyker: { focusDisciplines: ["telepathy"] } });
    ask.select = ["divination"];
    await useExemptus(a);
    expect(a.update).toHaveBeenCalledWith({ "system.psyker.focusDisciplines": ["telepathy", "divination"] });
    const b = actor([item("t", "talent", "Exemptus / Экземптус")], { psyker: { focusDisciplines: [] } });
    spend.reaction = false; ask.select = ["divination"];
    await useExemptus(b);
    expect(b.update).not.toHaveBeenCalled();
  });
});
