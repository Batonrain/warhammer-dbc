// ОД бойца, чей Ход начался, восполняются сразу, а не после шагов «конец Хода прежнего» (hooks.mjs, updateCombat):
// те ждут базу и окна, и боец секундами ходил с нулём ОД (19.12.2026).
import "../support/foundry-stub.mjs";
import { it, expect, vi, beforeAll } from "vitest";

const handlers = {};
globalThis.Hooks = { on: (n, f) => { (handlers[n] ??= []).push(f); }, once: () => {}, off: () => {}, callAll: () => {}, call: () => true };

function fighter(id, { stance = "standard", gate = null } = {}) {
  const flags = {};
  const a = {
    id, uuid: `Actor.${id}`, name: id, type: "character", isOwner: true, effects: [], statuses: new Set(), log: [],
    items: Object.assign([], { get: () => null }), flags: { "warhammer-dbc": flags },
    system: { meleeStance: stance, conditions: {}, characteristics: {}, wounds: { value: 10, max: 10 }, fatigue: {},
      actionPoints: { value: 0, max: 2 }, reactions: { value: 1, max: 1, defenseValue: 0, defenseMax: 0 } },
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; }, unsetFlag: async (_s, k) => { delete flags[k]; },
    getActiveTokens: () => [], getRollData: () => ({}),
    update: async ch => {
      a.log.push(Object.keys(ch).join());
      if (gate && "system.reactions.value" in ch) await gate;
      for (const [p, v] of Object.entries(ch)) {
        if (p.startsWith("flags")) continue;
        const keys = p.split("."); let n = a;
        for (const k of keys.slice(0, -1)) n = (n[k] ??= {});
        n[keys.at(-1)] = v;
      }
    }
  };
  return a;
}

function combatOf(id, ...actors) {
  const cs = actors.map((actor, i) => ({ id: `${id}${i}`, actor, actorId: actor.id, token: null }));
  return { id, started: true, round: 1, turn: 0, turns: cs, combatants: Object.assign([...cs], { get: x => cs.find(c => c.id === x) }),
    get combatant() { return cs[this.turn]; }, previous: { round: 1, turn: 0 }, getFlag: () => undefined, setFlag: async () => {}, flags: {} };
}
const fire = (combat, ch) => Promise.all(handlers.updateCombat.map(async f => f(combat, ch)));

const gm = { id: "gm", isSelf: true, isGM: true };
beforeAll(async () => {
  (await import("../../module/hooks.mjs")).registerHooks();
  Object.assign(game, { user: gm, users: Object.assign([gm], { activeGM: gm, get: () => gm }), scenes: [], time: { worldTime: 0 } });
}, 180_000);

/** Ход переходит от prev к next; конец Хода prev висит, пока не позвать release(). */
async function passTurn(id, next) {
  let release;
  const prev = fighter("prev", { stance: "aggressive", gate: new Promise(r => { release = r; }) });
  game.actors = [prev, next];
  const combat = game.combat = combatOf(id, prev, next);
  await fire(combat, { round: 1, turn: 0 });
  combat.turn = 1;
  const turn = fire(combat, { turn: 1 });
  await vi.waitFor(() => expect(prev.log.at(-1)).toBe("system.reactions.value"), 10_000);
  return { release, turn };
}

it("ОД полны, а старый Караул снят, пока конец Хода прежнего ещё идёт; новый Караул не стёрт", async () => {
  const next = fighter("next");
  await next.setFlag("warhammer-dbc", "overwatch", { old: true });
  const { release, turn } = await passTurn("a", next);
  expect(next.system.actionPoints.value).toBe(2);
  expect(next.getFlag("warhammer-dbc", "overwatch")).toBeUndefined();
  await next.setFlag("warhammer-dbc", "overwatch", { fresh: true });
  release();
  await turn;
  expect(next.getFlag("warhammer-dbc", "overwatch")).toEqual({ fresh: true });
}, 60_000);

it("Оглушение «до конца Хода прежнего»: ОД выдаются после его снятия, а не нулём заранее", async () => {
  const next = fighter("stunned");
  next.system.conditions.stunned = true;
  next.effects = [{ flags: { "warhammer-dbc": { conditionDuration: "stunned" } }, duration: {} }];
  const { release, turn } = await passTurn("b", next);
  expect(next.system.actionPoints.value).toBe(0);
  next.effects = [];
  next.system.conditions.stunned = false;
  release();
  await turn;
  expect(next.system.actionPoints.value).toBe(2);
}, 60_000);

it("Последний Актёр — тот же актор дважды: сперва конец его Хода (минус Реакция), потом сброс", async () => {
  const solo = fighter("solo", { stance: "aggressive" });
  game.actors = [solo];
  const twice = game.combat = combatOf("c", solo, solo);
  await fire(twice, { round: 1, turn: 0 });
  twice.turn = 1;
  await fire(twice, { turn: 1 });
  expect(solo.system.reactions.value).toBe(1);
}, 60_000);
