// Приёмка #612: варп-пламя Возвышенной Иконы Тзинча не пропадает, когда выбранный в прошлом бою
// носитель выбыл, и доходит до чемпиона, у которого есть свои подчинённые.
import "../support/foundry-stub.mjs";
import { describe, it, expect, afterEach } from "vitest";
import { rollTzeentchFlame } from "../../module/combat/exalted-icon.mjs";

const NS = "warhammer-dbc";
const prevActors = globalThis.game.actors;
const prev = { canvas: globalThis.canvas, fromUuidSync: globalThis.fromUuidSync, Roll: globalThis.Roll };
afterEach(() => { Object.assign(globalThis, prev); globalThis.game.actors = prevActors; });

function hero(uuid, { flags = {}, icon = false } = {}) {
  const f = { ...flags };
  return { uuid, name: uuid, type: "character", isOwner: true, flags: { [NS]: f },
    items: icon ? [{ type: "tool", name: "Exalted Icon", flags: { [NS]: { exaltedIcon: true, heldHand: "right", exaltedIconGod: "tzeentch" } }, system: {} }] : [],
    system: { allegiance: "tzeentch", patronGod: "tzeentch", characteristics: {} },
    getFlag: (_n, k) => f[k], setFlag: async (_n, k, v) => { f[k] = v; } };
}
function scene(actors) {
  globalThis.canvas = { scene: { tokens: actors.map(actor => ({ actor })) }, tokens: { placeables: [] } };
  globalThis.game.actors = actors;
  globalThis.fromUuidSync = u => actors.find(a => a.uuid === u) ?? null;
  globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = 7; return this; } };
}
const under = uuid => ({ commandedBy: { uuid } });

describe("варп-пламя Тзинча", () => {
  it("носителя прошлого боя нет в группе — пламя у командира", async () => {
    const boss = hero("Actor.C", { icon: true, flags: { tzeentchFlameBearer: { uuid: "Actor.gone" } } });
    scene([boss, hero("Actor.R", { flags: under("Actor.C") })]);
    expect(await rollTzeentchFlame(boss)).toMatchObject({ total: 7, subordinates: 1 });
  });

  it("носитель в группе — у командира пламени нет", async () => {
    const boss = hero("Actor.C", { icon: true, flags: { tzeentchFlameBearer: { uuid: "Actor.R" } } });
    scene([boss, hero("Actor.R", { flags: under("Actor.C") })]);
    expect(await rollTzeentchFlame(boss)).toBeNull();
  });

  it("назначенный чемпион со своими подчинёнными несёт пламя старшего командира", async () => {
    const boss = hero("Actor.C", { flags: { tzeentchFlameBearer: { uuid: "Actor.R" } } });
    const champ = hero("Actor.R", { icon: true, flags: under("Actor.C") });
    scene([boss, champ, hero("Actor.X", { flags: under("Actor.C") }), hero("Actor.r1", { flags: under("Actor.R") })]);
    expect(await rollTzeentchFlame(champ)).toMatchObject({ subordinates: 2 });   // группа старшего: Actor.R и Actor.X, а не один Actor.r1
  });
});
