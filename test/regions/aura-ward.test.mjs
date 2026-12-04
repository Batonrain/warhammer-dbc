// test/regions/aura-ward.test.mjs
//
// Корона Красной Бронзы против психической ауры (стр. 241; сверка core,
// пачка 3, хвост 04.12.2026): бросок щита при входе в психоауру и в начале
// Хода поддерживающего псайкера. Прогон аур — на подставной сцене (тот же
// приём, что test/combat/infernal-familiarity.test.mjs).

import "../support/foundry-stub.mjs";

import { describe, it, expect, vi, beforeEach } from "vitest";

const shieldRoll = vi.fn();
vi.mock("../../module/combat/damage.mjs", () => ({ rollShieldVsPsyAura: (...a) => shieldRoll(...a) }));
vi.mock("../../module/combat/psy-fields.mjs", () => ({
  psyAuraDescriptors: actor => actor.uuid === "Actor.psyker" ? [{
    sourceItemUuid: "Actor.psyker.Item.aura1", radius: 10, affects: "all", includesSelf: true, grant: [],
    immuneTraitNames: [], quality: "pr3", psychic: true, casterUuid: "Actor.psyker", label: "Щит Веры",
    grantData: () => [{ name: "Эффект ауры", type: "trait", system: {}, flags: {} }]
  }] : [],
  psyZoneDescriptors: async () => []
}));

const { sweepAurasOnScene, enqueueAuraWardTurnStart } = await import("../../module/regions/auras.mjs");
const { auraWardTurnStart, auraWardBlocks, pruneWardBlocks, dropWardBlocksOf, AURA_WARD_FLAG, AURA_CASTER_FLAG } =
  await import("../../module/regions/aura-ward.mjs");
const { psyAuraWardShield } = await import("../../module/rules/shield-gates.mjs");

const FLAG = "warhammer-dbc";

function crown({ active = true, patron = "khorne" } = {}) {
  const flags = { [FLAG]: { shieldOnlyVsWarp: true, shieldPatron: patron } };
  return { id: "crown", type: "forcefield", name: "Корона Красной Бронзы", flags,
    system: { equipped: true, status: active ? "active" : "inactive", currentRating: 80, overloadThreshold: 8 },
    getFlag: (s, k) => flags[s]?.[k] };
}

function makeActor(uuid, { items = [], allegiance = "khorne" } = {}) {
  const flags = { [FLAG]: {} };
  const log = { created: [], deleted: [] };
  const actor = {
    uuid, flags, items: [...items], system: { allegiance },
    getFlag: (s, k) => flags[s]?.[k],
    setFlag: async (s, k, v) => { flags[s][k] = v; },
    deleteEmbeddedDocuments: async (_t, ids) => { log.deleted.push(...ids); actor.items = actor.items.filter(i => !ids.includes(i.id)); },
    createEmbeddedDocuments: async (_t, data) => {
      log.created.push(...data);
      data.forEach((d, n) => actor.items.push({ ...d, id: `g${log.created.length}-${n}`, getFlag: (s, k) => d.flags?.[s]?.[k] }));
      return data;
    }
  };
  return { actor, log };
}

function world({ bearerItems = [crown()], allegiance = "khorne" } = {}) {
  const auraItem = { id: "aura1", uuid: "Actor.psyker.Item.aura1", type: "psychicPower", flags: { [FLAG]: { psyAura: { field: true } } }, getFlag: () => undefined };
  const psyker = { uuid: "Actor.psyker", items: [auraItem], flags: {}, getFlag: () => undefined,
    deleteEmbeddedDocuments: async () => {}, createEmbeddedDocuments: async d => d };
  const { actor: bearer, log } = makeActor("Actor.bearer", { items: bearerItems, allegiance });
  const tok = (actor, disposition, x) => ({ actor, disposition, hidden: false, x, y: 0, width: 1, height: 1, elevation: 0 });
  const scene = { id: "scene1", grid: { size: 100, distance: 1 }, regions: [], tokens: { contents: [tok(psyker, 1, 0), tok(bearer, 1, 300)] } };
  return { scene, bearer, log };
}

beforeEach(() => {
  shieldRoll.mockReset();
  globalThis.game = { ...globalThis.game, user: { ...globalThis.game?.user, isGM: true } };
});

describe("чистая часть", () => {
  it("вышел из ауры — отметка «погашено» забывается", () => {
    expect(pruneWardBlocks([{ src: "a" }, { src: "b" }], new Set(["b"]))).toEqual([{ src: "b" }]);
  });
  it("начало Хода псайкера снимает только его отметки", () => {
    expect(dropWardBlocksOf([{ src: "a", caster: "P1" }, { src: "b", caster: "P2" }], "P1")).toEqual([{ src: "b", caster: "P2" }]);
  });
  it("щит Короны: только кхорнит, только активный", () => {
    expect(psyAuraWardShield(makeActor("A", { items: [crown()] }).actor)?.id).toBe("crown");
    expect(psyAuraWardShield(makeActor("A", { items: [crown()], allegiance: "nurgle" }).actor)).toBeNull();
    expect(psyAuraWardShield(makeActor("A", { items: [crown({ active: false })] }).actor)).toBeNull();
  });
});

describe("прогон аур: вход носителя Короны в психоауру", () => {
  it("щит погасил — эффект не выдан, отметка записана", async () => {
    const { scene, bearer, log } = world();
    shieldRoll.mockResolvedValue(true);
    await sweepAurasOnScene(scene);
    expect(shieldRoll).toHaveBeenCalledOnce();
    expect(log.created).toHaveLength(0);
    expect(auraWardBlocks(bearer)).toEqual([{ src: "Actor.psyker.Item.aura1", caster: "Actor.psyker" }]);
  });

  it("щит не сработал — эффект выдан с меткой псайкера", async () => {
    const { scene, log } = world();
    shieldRoll.mockResolvedValue(false);
    await sweepAurasOnScene(scene);
    expect(log.created).toHaveLength(1);
    expect(log.created[0].flags[FLAG][AURA_CASTER_FLAG]).toBe("Actor.psyker");
  });

  it("повторный прогон (шаг токена) не бросает заново ни после успеха, ни после провала", async () => {
    for (const ok of [true, false]) {
      const { scene } = world();
      shieldRoll.mockReset();
      shieldRoll.mockResolvedValue(ok);
      await sweepAurasOnScene(scene);
      await sweepAurasOnScene(scene);
      expect(shieldRoll).toHaveBeenCalledOnce();
    }
  });

  it("без Короны — броска нет, эффект выдан", async () => {
    const { scene, log } = world({ bearerItems: [] });
    await sweepAurasOnScene(scene);
    expect(shieldRoll).not.toHaveBeenCalled();
    expect(log.created).toHaveLength(1);
  });
});

describe("начало Хода псайкера", () => {
  it("погашенное и выданное им снимается, следующий прогон бросает заново", async () => {
    const { scene, bearer } = world();
    shieldRoll.mockResolvedValue(true);
    await sweepAurasOnScene(scene);
    expect(await auraWardTurnStart(scene, "Actor.psyker")).toBe(true);
    expect(bearer.flags[FLAG][AURA_WARD_FLAG]).toEqual([]);
    shieldRoll.mockResolvedValue(false);
    await sweepAurasOnScene(scene);
    expect(shieldRoll).toHaveBeenCalledTimes(2);
    expect(bearer.items.some(i => i.getFlag(FLAG, AURA_CASTER_FLAG) === "Actor.psyker")).toBe(true);

    // Следующий Ход: выданный эффект снимается, бросок снова; успех — эффекта нет.
    expect(await auraWardTurnStart(scene, "Actor.psyker")).toBe(true);
    shieldRoll.mockResolvedValue(true);
    await sweepAurasOnScene(scene);
    expect(bearer.items.some(i => i.getFlag(FLAG, AURA_CASTER_FLAG) === "Actor.psyker")).toBe(false);
  });

  it("смена Хода через очередь аур: параллельный прогон не бросает щит второй раз (ревью 93ce06886)", async () => {
    const { scene } = world();
    shieldRoll.mockResolvedValue(true);
    await sweepAurasOnScene(scene);
    shieldRoll.mockReset();
    shieldRoll.mockImplementation(() => new Promise(r => setTimeout(() => r(false), 20)));
    await Promise.all([enqueueAuraWardTurnStart(scene, "Actor.psyker"), enqueueAuraWardTurnStart(scene, "Actor.psyker")]);
    expect(shieldRoll).toHaveBeenCalledTimes(2);
  });

  it("Ход другого актора ничего не трогает", async () => {
    const { scene } = world();
    shieldRoll.mockResolvedValue(true);
    await sweepAurasOnScene(scene);
    expect(await auraWardTurnStart(scene, "Actor.someoneElse")).toBe(false);
  });
});
