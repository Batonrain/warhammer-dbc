// Ждущие записи разведки (06.12.2026): Финале — видевшие враги, Мортидо — свой Ход и враги в поле
// зрения, Пожиратель Греха — только убитый и одна душа один раз.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { captured } from "../support/foundry-stub.mjs";

// Видимость задаёт тест: пары «кто>кого» (направление важно: Финале — враг видит Воина, Мортидо — Моритат видит врага).
const seen = vi.hoisted(() => ({ ids: new Set() }));
vi.mock("../../module/rules/perception.mjs", async orig => ({
  ...(await orig()),
  perceives: (a, b) => ({ seen: seen.ids.has(`${a?.id}>${b?.id}`) })
}));
vi.mock("../../module/apps/infamy-points.mjs", () => ({ changeActorInfamy: async () => ({ changed: true, before: 1, after: 2 }) }));
vi.mock("../../module/helpers/test-card.mjs", () => ({ postTestCard: async () => {} }));
vi.mock("../../module/combat/astartes-elite-ui.mjs", async orig => ({ ...(await orig()), infoCard: async () => {} }));

const { livingFoeTokens } = await import("../../module/combat/perception-scene.mjs");
const { finaleAudience } = await import("../../module/combat/note-warrior.mjs");
const { useMortido } = await import("../../module/combat/elite-buttons.mjs");
const { useSinEater } = await import("../../module/combat/bronenosets-talents.mjs");

const actorOf = (name, flags = {}, extra = {}) => ({
  name, uuid: `Actor.${name}`, flags: { "warhammer-dbc": flags },
  getFlag(ns, k) { return this.flags[ns]?.[k]; }, ...extra
});
const tok = (id, disposition, actor) => ({ actor, document: { id, disposition } });

let me, hero, foeA, foeB, dead, friend, neutral;
beforeEach(() => {
  captured.warnings.length = 0;
  hero = actorOf("hero");
  me = { id: "me", disposition: 1 };
  hero.getActiveTokens = () => [me];
  foeA = actorOf("foeA"); foeB = actorOf("foeB"); dead = actorOf("dead", { deceased: true });
  friend = actorOf("friend"); neutral = actorOf("neutral");
  globalThis.canvas = { ready: true, tokens: { placeables: [
    tok("me", 1, hero), tok("a", -1, foeA), tok("b", -1, foeB), tok("d", -1, dead), tok("f", 1, friend), tok("n", 0, neutral)] },
    scene: { tokenVision: false, regions: [], grid: { size: 100, distance: 1 } } };
  globalThis.game.user = { targets: new Set() };
  globalThis.game.combat = null;
  seen.ids = new Set();
});

describe("живые враги сцены", () => {
  it("без своих, нейтральных и убитых", () => {
    expect(livingFoeTokens(me, hero).map(t => t.actor.name)).toEqual(["foeA", "foeB"]);
  });
});

describe("Финале: аудитория", () => {
  it("без целей — только враги, которые видят Воина", () => {
    seen.ids = new Set(["b>me", "me>a"]);   // Воин видит A, но A его — нет
    expect(finaleAudience(hero).map(a => a.name)).toEqual(["foeB"]);
  });
  it("из наведённых целей убитые выпадают", () => {
    game.user.targets = new Set([{ actor: foeA }, { actor: dead }]);
    expect(finaleAudience(hero).map(a => a.name)).toEqual(["foeA"]);
  });
});

describe("Мортидо", () => {
  const moritat = () => Object.assign(hero, {
    items: [{ type: "talent", name: "Mortido / Мортидо" }],
    system: { reactions: { value: 1, defenseValue: 1 } },
    update: vi.fn(async () => {})
  });
  it("не в свой Ход — отказ, Реакции целы", async () => {
    const a = moritat();
    game.combat = { started: true, combatant: { actor: foeA } };
    seen.ids = new Set(["me>a"]);
    await useMortido(a);
    expect(a.update).not.toHaveBeenCalled();
    expect(captured.warnings.at(-1)).toMatch(/своего Хода/);
  });
  it("никого в поле зрения — отказ (враг видит Моритата, но не он врага)", async () => {
    const a = moritat();
    game.combat = { started: true, combatant: { actor: a } };
    seen.ids = new Set(["a>me"]);
    await useMortido(a);
    expect(a.update).not.toHaveBeenCalled();
    expect(captured.warnings.at(-1)).toMatch(/нет противников/);
  });
  it("свой Ход и враг виден — Реакции сгорают", async () => {
    const a = moritat();
    game.combat = { started: true, combatant: { actor: a } };
    seen.ids = new Set(["me>a"]);
    await useMortido(a);
    expect(a.update).toHaveBeenCalledWith({ "system.reactions.value": 0, "system.reactions.defenseValue": 0 });
  });
});

describe("Пожиратель Греха", () => {
  const eater = () => {
    const a = actorOf("eater");
    a.items = [{ type: "talent", name: "Sin Eater / Пожиратель Греха" }];
    a.effects = [];
    a.createEmbeddedDocuments = vi.fn(async (_t, docs) => {
      a.effects.push(...docs.map(d => ({ ...d, getFlag(ns, k) { return d.flags[ns]?.[k]; } })));
    });
    return a;
  };
  const champ = (deceased) => actorOf("champ", { deceased }, { system: { corruption: { value: 40 } } });
  it("живой чемпион — душу не забрать", async () => {
    const a = eater();
    game.user.targets = new Set([{ actor: champ(false) }]);
    await useSinEater(a);
    expect(a.createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(captured.warnings.at(-1)).toMatch(/не отмечен убитым/);
  });
  it("убитый — +1, повторно та же душа не считается", async () => {
    const a = eater();
    game.user.targets = new Set([{ actor: champ(true) }]);
    await useSinEater(a);
    expect(a.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
    expect(a.effects[0].flags["warhammer-dbc"].sinEaterEaten).toEqual(["Actor.champ"]);
    await useSinEater(a);
    expect(a.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
    expect(captured.warnings.at(-1)).toMatch(/уже поглощена/);
  });
});
