import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { sheetOf, fakeForm } from "../support/foundry-stub.mjs";
import { setFactionIndex, clearFactionIndex } from "../../module/rules/factions.mjs";
import { registerRuleSource, clearRuleSources, getRuleSources } from "../../module/rules/sources.mjs";
import { LOGIS_ROUTINE_RULE } from "../../module/rules/logis-phase2.mjs";

const { WarhammerCharacterSheet } = await import("../../module/sheets/actor-sheet.mjs");
const { testCalc } = await import("../../module/sheets/roll-window/calc.mjs");

const TREE = [
  { key: "imperium", name: "Империум" },
  { key: "adeptus-astartes", name: "Адептус Астартес", parent: "imperium" },
  { key: "chaos", name: "Хаос" }
];

beforeEach(() => setFactionIndex(TREE));
afterEach(() => clearFactionIndex());

const AW = { id: "aw", type: "talent", name: "Ancient Warrior / Древний Воин", system: {}, getFlag: () => undefined };

const actorOf = (system, items = []) => sheetOf(WarhammerCharacterSheet, {
  items, characteristics: { fel: { total: 40 }, int: { total: 40 }, ag: { total: 35 } }, skills: {}, fatigue: { value: 0 }, ...system
}).actor;
const calcOf = (actor, over = {}) => testCalc(actor, {
  ctx: { kind: "skill", char: "fel", skill: "charm" }, autoTarget: null, charKey: "fel", fixedChar: false, entry: null, baseTotal: 40, helpers: { a: [], b: [] }, ...over
});
const sum = side => side.base + side.difficulty + side.lines.reduce((n, l) => n + (typeof l.value === "number" ? l.value : 0), 0);

describe("Комбинированный тест: «Собеседник» меняет Порог обеих сторон", () => {
  it("Древний Воин: выбранная группа прибавляет +10 и первому, и второму тесту", () => {
    const calc = calcOf(actorOf({ skills: { charm: { total: 50, rank: "trained" } } }, [AW]));
    const form = faction => fakeForm({ "#kind-combined": true, "#cmb-b-target-select": "skill:charm", "#cmb-b-char-select": "fel", "#social-faction-select": faction });
    expect([calc.a(form("")).total, calc.b(form("")).total]).toEqual([40, 50]);
    expect([calc.a(form("talent:ancient-warrior")).total, calc.b(form("talent:ancient-warrior")).total]).toEqual([50, 60]);
  });
});

describe("Чек сходится: Характеристика, Сложность и строки дают показанный Порог", () => {
  it("необученный Навык, Усталость и Ассистент; Сложность своей строкой", () => {
    const actor = actorOf({ skills: { charm: { total: 20, rank: "untrained" } }, fatigue: { value: 1 } });
    const calc = calcOf(actor, { entry: actor.system.skills.charm, baseTotal: 20, helpers: { a: [{ uuid: "Actor.x", name: "Азуран" }], b: [] } });
    const a = calc.a(fakeForm({ "#test-difficulty": "-10" }));
    expect(a.lines.map(l => [l.label, l.value])).toEqual([["Навык не обучен", -20], ["😓 Усталость", -10], ["Помогает Азуран", 10]]);
    expect(a.total).toBe(10);
    expect(sum(a)).toBe(a.total);
  });

  it("смена Характеристики пересчитывает обе стороны, Ранг остаётся", () => {
    const actor = actorOf({ skills: { charm: { total: 50, rank: "trained" } } });
    const calc = calcOf(actor, { entry: actor.system.skills.charm, baseTotal: 50 });
    const form = fakeForm({ "#skill-char-select": "ag", "#cmb-b-target-select": "skill:charm", "#cmb-b-char-select": "int" });
    expect(calc.a(form)).toMatchObject({ char: "ag", target: 45 });
    expect(calc.b(form)).toMatchObject({ char: "int", bookChar: "fel", target: 50 });
  });

  it("второй тест не выбран — второй стороны нет", () => {
    expect(calcOf(actorOf({})).b(fakeForm({ "#cmb-b-target-select": "" }))).toBeNull();
  });

  it("показатель без Характеристики (Порча): его значение и есть основа, строк нет", () => {
    const a = calcOf(actorOf({}), { ctx: { kind: "skill", char: "cor" }, charKey: "cor", fixedChar: true, baseTotal: 25 }).a(fakeForm());
    expect(a).toMatchObject({ base: 25, total: 25, lines: [] });
  });

  it("цель сцены, которую бросок Характеристики не видит, в Порог не попадает", () => {
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "x", label: "Против цели", when: { targetHasTrait: "Synesthesia" }, effects: [{ kind: "rollBonus", target: "skill:charm", value: -20, auto: true }] }]);
    try {
      const foe = { items: [{ type: "mutation", name: "Synesthesia" }] };
      const ctx = { kind: "skill", char: "fel", skill: "charm", targetActor: foe };
      expect(calcOf(actorOf({}), { ctx, autoTarget: foe }).a(fakeForm()).total).toBe(20);
      expect(calcOf(actorOf({}), { ctx, autoTarget: null }).a(fakeForm()).total).toBe(40);
    } finally {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });
});

describe("Что ещё меняет Порог в окне", () => {
  const saved = getRuleSources();
  const rules = list => { clearRuleSources(); registerRuleSource("test", () => list); };
  const auto = (id, value, when) => ({ id, label: id, when, effects: [{ kind: "rollBonus", target: "all", value, auto: true }] });
  afterEach(() => {
    clearRuleSources();
    for (const [key, fn] of saved) registerRuleSource(key, fn);
  });

  it("Очки Бесчестия: +10 за каждое только этому тесту", () => {
    const calc = calcOf(actorOf({ skills: { charm: { total: 50, rank: "trained" } } }));
    const form = fakeForm({ "#infamy-boost": "2", "#kind-combined": true, "#cmb-b-target-select": "skill:charm", "#cmb-b-char-select": "fel" });
    expect([calc.a(form).total, calc.b(form).total]).toEqual([60, 50]);
  });

  it("Чувство: правило про слух молчит, пока слух не выбран", () => {
    rules([auto("Оглох", -30, { testSense: ["hearing"] })]);
    const calc = calcOf(actorOf({}));
    expect(["", "sight", "hearing"].map(sense => calc.a(fakeForm({ "#sense-select": sense })).total)).toEqual([40, 40, 10]);
  });

  it("Логис Рутина не помогает Расширенному тесту", () => {
    rules([auto(LOGIS_ROUTINE_RULE, 10)]);
    const calc = calcOf(actorOf({}));
    expect([calc.a(fakeForm()).total, calc.a(fakeForm({ "#kind-extended": true })).total]).toEqual([50, 40]);
  });

  it("Ассистенты у каждого из двух тестов свои", () => {
    const calc = calcOf(actorOf({ skills: { charm: { total: 50, rank: "trained" } } }), { helpers: { a: [], b: [{ uuid: "Actor.x", name: "Азуран" }] } });
    const form = fakeForm({ "#kind-combined": true, "#cmb-b-target-select": "skill:charm", "#cmb-b-char-select": "fel" });
    expect([calc.a(form).total, calc.b(form).total]).toEqual([40, 60]);
  });
});
