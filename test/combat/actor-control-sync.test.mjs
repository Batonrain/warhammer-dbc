// test/combat/actor-control-sync.test.mjs — «Под контролем»: выдать контролёру и вернуть как было.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { syncControl, syncAvatarControl, controllerDied, controlSourceChanged, controlInitiative, controlActorGone, controlReady, sweepCombatControl }
  from "../../module/combat/actor-control-sync.mjs";
import { restoreOwnership } from "../../module/helpers/ownership.mjs";
import { releaseMinion } from "../../module/combat/minion-gm-control.mjs";

const NS = "warhammer-dbc";
const saved = {};
let world;

const setPath = (root, path, value) => {
  const keys = path.split(".");
  let o = root;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  const last = keys.at(-1);
  if (last.startsWith("-=")) delete o[last.slice(2)];
  else o[last] = value;
};
/** Как ядро 14: «-=» в правах — отказ всей записи; карта прав целиком — замена. */
function doc(uuid, extra = {}) {
  const d = {
    uuid, id: uuid.split(".").at(-1), name: uuid, flags: {}, system: {}, items: [], effects: [], updates: [], ...extra,
    async update(data) {
      d.updates.push(data);
      if (Object.keys(data).some(k => k.startsWith("ownership.-="))) return undefined;
      for (const [k, v] of Object.entries(data)) setPath(d, k, v);
      return d;
    },
    getFlag: (_s, k) => d.flags[NS]?.[k],
    setFlag: async (_s, k, v) => { (d.flags[NS] ??= {})[k] = v; },
    unsetFlag: async (_s, k) => { if (d.flags[NS]) delete d.flags[NS][k]; },
    testUserPermission: u => (d.ownership?.[u.id] ?? d.ownership?.default ?? 0) >= 3,
    createEmbeddedDocuments: async () => [], deleteEmbeddedDocuments: async () => []
  };
  return d;
}
function actor(uuid, extra = {}) {
  const a = doc(uuid, { ownership: { default: 0 }, ...extra });
  for (const i of a.items) i.actor = a;
  a.items.get = id => a.items.find(i => i.id === id);
  world.push(a);
  return a;
}
const control = (a, c) => { (a.flags[NS] ??= {}).controlledBy = c; };
const release = a => { delete a.flags[NS].controlledBy; };

beforeEach(() => {
  resetCaptured();
  world = [];
  for (const k of ["game", "fromUuid", "CONST"]) saved[k] = globalThis[k];
  globalThis.CONST = { ...globalThis.CONST, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 }, TOKEN_DISPOSITIONS: { HOSTILE: -1 } };
  globalThis.fromUuid = async u => world.find(x => x.uuid === u) ?? world.flatMap(x => x.items ?? []).find(i => i.uuid === u) ?? null;
  const users = Object.assign([{ id: "gm", isGM: true }, { id: "p1", isGM: false }], { activeGM: { isSelf: true } });
  globalThis.game = { ...globalThis.game, users, user: { isGM: true, id: "gm" }, actors: world, scenes: [], combats: Object.assign([], { get: () => null }), combat: null, time: { worldTime: 0 } };
});
afterEach(() => { for (const k of Object.keys(saved)) globalThis[k] = saved[k]; });

describe("права", () => {
  const pair = (level, kind = "possession") => {
    const c = actor("Actor.c", { ownership: { default: 0, p1: 3 } });
    const t = actor("Actor.t", { ownership: { default: 0, ...(level == null ? {} : { p1: level }) } });
    control(t, { controllerUuid: c.uuid, kind, permanent: true });
    return { c, t };
  };
  for (const level of [null, 2]) it(`выданы и возвращены (было ${level ?? "ничего"})`, async () => {
    const { c, t } = pair(level);
    await syncControl(t);
    expect(t.ownership.p1).toBe(3);
    expect(c.flags[NS].controls).toEqual([{ uuid: "Actor.t", name: "Actor.t", kind: "possession" }]);
    release(t);
    await syncControl(t);
    expect(t.ownership).toEqual(level == null ? { default: 0 } : { default: 0, p1: level });
    expect(t.flags[NS].controlGrants).toBeUndefined();
    expect(c.flags[NS].controls).toBeUndefined();
  });
  it("ядро не вернуло права — выданное остаётся записанным", async () => {
    const { t } = pair(null);
    await syncControl(t);
    release(t);
    const update = t.update;
    t.update = async d => (d.ownership ? undefined : update(d));
    await expect(syncControl(t)).rejects.toThrow();
    expect(t.flags[NS].controlGrants).toBeTruthy();
  });
  it("вытеснение: прежний контролёр теряет права, новый получает", async () => {
    const { c, t } = pair(null);
    await syncControl(t);
    const c2 = actor("Actor.c2", { ownership: { default: 0, p2: 3 } });
    game.users.push({ id: "p2", isGM: false });
    control(t, { controllerUuid: c2.uuid, kind: "enthrall", permanent: true });
    await syncControl(t);
    expect(t.ownership).toEqual({ default: 0, p2: 3 });
    expect(c.flags[NS].controls).toBeUndefined();
  });
  it("Миньону ГМ возвращает карту целиком", async () => {
    const m = actor("Actor.m", { ownership: { default: 0, p1: 2, p2: 2 }, flags: { [NS]: { gmControl: { ownership: { default: 0, p1: 3 } } } } });
    await releaseMinion(m);
    expect(m.ownership).toEqual({ default: 0, p1: 3 });
    expect(await restoreOwnership(m, [])).toBe(true);
  });
});

describe("источник и контролёр", () => {
  const power = (over = {}) => doc("Item.p", { type: "psychicPower", name: "Enthrall / Порабощение", system: { isSustained: true, sustainedTargetUuid: "Actor.old" }, ...over });
  it("последняя марионетка вырвалась — сила не поддерживается; цель поддержания обновлена", async () => {
    const p = power(), c = actor("Actor.c", { items: [p] }), t = actor("Actor.t");
    control(t, { controllerUuid: c.uuid, kind: "enthrall", sourceItemUuid: p.uuid, permanent: true });
    await syncControl(t);
    expect(p.system.sustainedTargetUuid).toBe("Actor.t");
    release(t);
    await syncControl(t);
    expect(p.system.isSustained).toBe(false);
  });
  it("держит ещё одну цель — поддержание остаётся", async () => {
    const p = power(), c = actor("Actor.c", { items: [p] }), t = actor("Actor.t"), t2 = actor("Actor.t2");
    for (const x of [t, t2]) { control(x, { controllerUuid: c.uuid, kind: "enthrall", sourceItemUuid: p.uuid, permanent: true }); await syncControl(x); }
    release(t);
    await syncControl(t);
    expect(p.system.isSustained).toBe(true);
  });
  it("силу сняли — марионетка свободна; чужая правка предмета не в счёт", async () => {
    const p = power({ system: { isSustained: false } }), c = actor("Actor.c", { items: [p] }), t = actor("Actor.t");
    control(t, { controllerUuid: c.uuid, kind: "enthrall", sourceItemUuid: p.uuid });
    await controlSourceChanged(p, { name: "x" });
    expect(t.flags[NS].controlledBy).toBeTruthy();
    await controlSourceChanged(p, { system: { isSustained: false } });
    expect(t.flags[NS].controlledBy).toBeUndefined();
  });
  it("контролёр погиб: Порабощение отпускает, Принуждение — нет", async () => {
    const c = actor("Actor.c", { flags: { [NS]: { controls: [{ uuid: "Actor.a", kind: "enthrall" }, { uuid: "Actor.b", kind: "compel" }] } } });
    const a = actor("Actor.a"), b = actor("Actor.b");
    control(a, { controllerUuid: c.uuid, kind: "enthrall" });
    control(b, { controllerUuid: c.uuid, kind: "compel" });
    await controllerDied(c, { flags: { [NS]: { deceased: true } } });
    expect([a, b].map(x => !!x.flags[NS].controlledBy)).toEqual([false, true]);
  });
  it("контролёр удалён — марионетки свободны; цель удалена — контролёр забывает и не поддерживает", async () => {
    const p = power(), c = actor("Actor.c", { items: [p], flags: { [NS]: { controls: [{ uuid: "Actor.t", kind: "enthrall" }] } } });
    const puppet = actor("Actor.x");
    control(puppet, { controllerUuid: "Actor.gone", kind: "compel" });
    await controlActorGone("Actor.gone");
    expect(puppet.flags[NS].controlledBy).toBeUndefined();
    await controlActorGone("Actor.t");
    expect(c.flags[NS].controls).toBeUndefined();
    expect(p.system.isSustained).toBe(false);
  });
  it("мир открыт: без контролёра, без источника и без пары — снято, живой контроль остаётся", async () => {
    const p = power(), c = actor("Actor.c", { items: [p], flags: { [NS]: { controls: [{ uuid: "Actor.nobody", kind: "compel" }, { uuid: "Actor.live", kind: "enthrall" }] } } });
    const orphan = actor("Actor.orphan"), dead = actor("Actor.dead"), live = actor("Actor.live");
    control(orphan, { controllerUuid: "Actor.gone", kind: "compel", permanent: true });
    control(dead, { controllerUuid: c.uuid, kind: "enthrall", sourceItemUuid: "Item.gone", permanent: true });
    control(live, { controllerUuid: c.uuid, kind: "enthrall", sourceItemUuid: p.uuid, permanent: true });
    await controlReady();
    expect([orphan, dead, live].map(x => !!x.flags[NS].controlledBy)).toEqual([false, false, true]);
    expect(c.flags[NS].controls.map(x => x.uuid)).toEqual(["Actor.live"]);
  });
});

describe("Аватар Металла", () => {
  it("гибель Архимагоса или снятие контроля гасит метку, обратно он не встаёт", async () => {
    const arch = actor("Actor.c", { flags: { [NS]: { avatarOfMetal: { uuid: "Actor.t", name: "t" } } } }), t = actor("Actor.t");
    await syncAvatarControl(arch);
    await syncControl(t);
    expect(t.flags[NS].controlledBy).toMatchObject({ kind: "avatar", controllerUuid: "Actor.c" });
    await controllerDied(arch, { flags: { [NS]: { deceased: true } } });
    await syncControl(t);
    expect(t.flags[NS].controlledBy).toBeUndefined();
    expect(arch.flags[NS].avatarOfMetal).toBeUndefined();
    await syncAvatarControl(arch);
    expect(t.flags[NS].controlledBy).toBeUndefined();
  });
  it("метка снята — контроль снят", async () => {
    const arch = actor("Actor.c", { flags: { [NS]: { avatarOfMetal: { uuid: "Actor.t", name: "t" } } } }), t = actor("Actor.t");
    await syncAvatarControl(arch);
    await syncControl(t);
    await arch.unsetFlag(NS, "avatarOfMetal");
    await syncAvatarControl(arch);
    expect(t.flags[NS].controlledBy).toBeUndefined();
  });
});

describe("бой", () => {
  const fight = list => {
    const combat = { id: "cb", started: true, round: 3, turn: 0, combatants: list };
    combat.combatants.get = id => list.find(c => c.id === id);
    for (const c of list) { c.parent = combat; c.update = async d => Object.assign(c, d); }
    game.combats = Object.assign([combat], { get: id => (id === "cb" ? combat : null) });
    return combat;
  };
  it("марионетка за контролёром, переброс Инициативы её не отрывает, потом — своё значение", async () => {
    const c = actor("Actor.c"), t = actor("Actor.t");
    const cc = { id: "1", actor: c, initiative: 12 }, tc = { id: "2", actor: t, initiative: 5 };
    fight([cc, tc]);
    control(t, { controllerUuid: c.uuid, kind: "enthrall", permanent: true });
    await syncControl(t);
    expect(tc.initiative).toBeCloseTo(11.99);
    cc.initiative = 20;
    await controlInitiative(cc);
    expect(tc.initiative).toBeCloseTo(19.99);
    tc.initiative = 7;
    await controlInitiative(tc);
    expect(tc.initiative).toBeCloseTo(19.99);
    release(t);
    await syncControl(t);
    expect(tc.initiative).toBe(7);
  });
  it("сторона токена меняется и возвращается", async () => {
    const tok = doc("Token.t", { disposition: 1 });
    world.push(tok);
    const t = actor("Actor.t", { token: tok });
    control(t, { controllerUuid: "", kind: "uprising", controllerName: "дух" });
    await syncControl(t);
    expect(tok.disposition).toBe(-1);
    release(t);
    await syncControl(t);
    expect(tok.disposition).toBe(1);
  });
  it("срок в Раундах — по своему бою и для выбывших из трекера", async () => {
    const t = actor("Actor.t");
    const combat = fight([]);
    control(t, { controllerUuid: "", kind: "harbinger", unit: "round", combatId: "cb", expiresAtRound: 5 });
    await sweepCombatControl({ id: "other", round: 9 });
    expect(t.flags[NS].controlledBy).toBeTruthy();
    combat.round = 6;
    await sweepCombatControl(combat);
    expect(t.flags[NS].controlledBy).toBeUndefined();
  });
});
