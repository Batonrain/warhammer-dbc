// test/apps/wizard-undo.test.mjs
//
// 19.12: в Мастере создания вернулись «Назад» и сменили Расу или Архетип — на
// листе оставались Черты, Раны и опыт прежнего выбора. Здесь проверяется сам
// откат и то, что Этап применяется заново только при смене выбора.

import { describe, it, expect, vi } from "vitest";
import "../support/foundry-stub.mjs";
import { CharacterWizard } from "../../module/apps/character-wizard.mjs";
import { stepChanges, undoneValue, undoStep } from "../../module/apps/wizard-undo.mjs";
import { raceItemCurrent } from "../../module/apps/races.mjs";

vi.mock("../../module/apps/compendium-browser.mjs", () => ({ openCompendiumBrowser: vi.fn() }));
const races = vi.hoisted(() => ({ applied: [] }));
vi.mock("../../module/apps/races.mjs", async orig => ({
  ...await orig(),
  // Раса кладёт носитель, Черту, Раны и Порчу (Порчу при удалении Черты снимает хук).
  applyRace: async (actor, key) => {
    races.applied.push(key);
    actor.add({ _id: `race-${key}`, type: "race", system: { key }, originGrant: "race" });
    actor.add({ _id: `trait-${key}`, type: "trait", corruption: 5 });
    await actor.update({ "system.corruption.value": actor.system.corruption.value + 5,
      "system.wounds.max": actor.system.wounds.max + (key === "ogryn" ? 15 : 3) });
  }
}));

function makeActor(system) {
  const items = [];
  items.get = id => items.find(i => i._id === id);
  const actor = {
    id: "a1", items, flags: {}, updates: [],
    system: { race: "", subrace: "", archetype: "", characteristics: {}, wounds: { max: 0 }, corruption: { value: 0 }, ...system },
    add(i) { items.push({ ...i, id: i._id, getFlag: (_s, k) => i[k] }); },
    toObject: () => ({ items: items.map(i => ({ _id: i._id })), system: structuredClone(actor.system), flags: structuredClone(actor.flags) }),
    getFlag: () => undefined,
    async update(data) {
      actor.updates.push(data);
      for (const [path, v] of Object.entries(data)) {
        const keys = path.split("."); let last = keys.pop();
        const obj = keys.reduce((o, k) => (o[k] ??= {}), actor);
        if (last.startsWith("-=")) delete obj[last.slice(2)]; else obj[last] = v;
      }
    },
    async deleteEmbeddedDocuments(_t, ids) {
      for (const id of ids) {
        const [gone] = items.splice(items.findIndex(i => i._id === id), 1);
        // Хук deleteItem: сам возвращает Порчу, и его никто не ждёт.
        if (gone.corruption) setTimeout(() => { actor.system.corruption.value -= gone.corruption; }, 20);
      }
    }
  };
  return actor;
}

function wizard(actor) {
  const app = Object.create(CharacterWizard.prototype);
  Object.defineProperty(app, "actor", { get: () => actor });
  Object.defineProperty(app, "element", { value: null });
  Object.assign(app, { stepIndex: 0, pendingMechChoices: [], talentPicks: {}, _stepChanges: [],
    _appliedOrigin: null, _appliedArchetype: null, _isClosing: false, render: vi.fn() });
  return app;
}

describe("undoneValue: откат не теряет правку, сделанную после Этапа", () => {
  it("числа, списки, строки", () => {
    expect(undoneValue(15, 0, 15)).toBe(0);
    expect(undoneValue(18, 0, 15)).toBe(3);
    expect(undoneValue([{ s: "Хаос" }, { s: "Война" }], [], [{ s: "Хаос" }])).toEqual([{ s: "Война" }]);
    expect(undoneValue("новое", "", "от Этапа")).toBe("новое");
  });
});

describe("undoStep", () => {
  it("лист возвращается к виду до Этапа, новый флаг удаляется", async () => {
    const actor = makeActor({ wounds: { max: 2 } });
    const before = actor.toObject();
    actor.add({ _id: "t1", type: "trait", corruption: 5 });
    await actor.update({ "system.corruption.value": 5, "system.wounds.max": 17, "flags.warhammer-dbc.startLevelApplied": true });
    const changes = stepChanges(before, actor.toObject());

    await undoStep(actor, changes, async () => { await new Promise(r => setTimeout(r, 50)); return actor.toObject(); });

    expect(actor.items).toHaveLength(0);
    expect(actor.system.wounds.max).toBe(2);
    expect(actor.system.corruption.value).toBe(0); // не −5: хук и откат не вычитают дважды
    expect(actor.flags["warhammer-dbc"]).toEqual({});
  });
});

describe("Этап 1 после «Назад»", () => {
  const go = async app => { app.stepIndex = 0; await app._onNext(); await vi.waitFor(() => expect(app.stepIndex).toBe(1), 4000); };

  it("раса сменилась — прежняя снята целиком, новая выдана", async () => {
    races.applied.length = 0;
    const actor = makeActor({ race: "ogryn" });
    const app = wizard(actor);
    await go(app);
    expect(actor.system.wounds.max).toBe(15);

    actor.system.race = "human";
    await go(app);

    expect(races.applied).toEqual(["ogryn", "human"]);
    expect(actor.items.map(i => i._id)).toEqual(["race-human", "trait-human"]);
    expect(actor.system.wounds.max).toBe(3);
    expect(actor.system.corruption.value).toBe(5);
    expect(raceItemCurrent(actor)).toBe(true);
  }, 10000);

  it("ничего не меняли — раса второй раз не выдаётся", async () => {
    races.applied.length = 0;
    const app = wizard(makeActor({ race: "human" }));
    await go(app);
    await go(app);
    expect(races.applied).toEqual(["human"]);
  }, 10000);
});

describe("Этап 3 после «Назад»", () => {
  it("архетип сменился — выданное прежним и Этапом 4 снимается, Этапы 1–2 остаются", async () => {
    const actor = makeActor({ race: "human" });
    const app = wizard(actor);
    const give = (step, id, wounds) => app._tracked(step, async () => {
      actor.add({ _id: id, type: "talent" });
      await actor.update({ "system.wounds.max": actor.system.wounds.max + wounds });
    });
    await give("origin", "race", 1);
    await give("characteristics", "char", 2);
    await give("archetype", "arch", 10);
    await give("aspirations", "asp", 20);
    app._appliedOrigin = "x";

    await app._undoFrom("archetype");

    expect(actor.items.map(i => i._id)).toEqual(["race", "char"]);
    expect(actor.system.wounds.max).toBe(3);
    expect(app._appliedOrigin).toBe("x");
  }, 10000);

  it("вернулись и ничего не меняли — Этап не применяется ещё раз", async () => {
    const app = wizard(makeActor({ race: "human", archetype: "champion" }));
    app._resolvedTalentChoices = () => ["Ambidextrous"];
    app._finishArchetypeStep = vi.fn();
    app._appliedArchetype = app._archetypeKey();
    expect(await app._advanceArchetypeStep()).toBe(true);
    expect(app._finishArchetypeStep).not.toHaveBeenCalled();
  });
});

describe("Талант «на выбор»", () => {
  it("список не трогали — выдаётся первый вариант, он и стоит на экране", () => {
    const app = wizard(makeActor({}));
    app._archTalentChoices = () => ({ fixed: [], choices: [{ type: "or", options: ["Ambidextrous", "Quick Draw"] }] });
    expect(app._resolvedTalentChoices()).toEqual(["Ambidextrous"]);
    app.talentPicks = { "0:0": "Quick Draw" };
    expect(app._resolvedTalentChoices()).toEqual(["Quick Draw"]);
  });
});
