// Аудит 25.12, баги 4+5 (hooks.mjs, updateCombat): «Предыдущий Ход» — не новый Ход;
// Ход после удаления текущего бойца из трекера и первый конец Хода после F5 ГМа.
import "../support/foundry-stub.mjs";
import { it, expect, beforeAll } from "vitest";

const handlers = {};
const onceReady = [];
globalThis.Hooks = {
  on: (n, f) => { (handlers[n] ??= []).push(f); }, once: (n, f) => { if (n === "ready") onceReady.push(f); }, off: () => {},
  callAll: (n, ...a) => { for (const f of handlers[n] ?? []) f(...a); }, call: () => true
};

function fighter(id) {
  const flags = {};
  const a = {
    id, uuid: `Actor.${id}`, name: id, type: "character", isOwner: true, effects: [], statuses: new Set(),
    items: Object.assign([], { get: () => null }), flags: { "warhammer-dbc": flags },
    system: { meleeStance: "standard", conditions: {}, characteristics: {}, wounds: { value: 10, max: 10 }, fatigue: {},
      actionPoints: { value: 0, max: 2 }, reactions: { value: 0, max: 1, defenseValue: 0, defenseMax: 0 } },
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; }, unsetFlag: async (_s, k) => { delete flags[k]; },
    getActiveTokens: () => [], getRollData: () => ({}),
    update: async ch => {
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
  const combatants = Object.assign([...cs], { get: x => combatants.find(c => c.id === x), has: x => combatants.some(c => c.id === x) });
  return { id, started: true, round: 1, turn: 0, turns: combatants, combatants,
    get combatant() { return combatants[this.turn]; }, previous: { round: 1, turn: 0 }, getFlag: () => undefined, setFlag: async () => {}, flags: {} };
}
const fire = (combat, ch, options = {}) => Promise.all(handlers.updateCombat.map(async f => f(combat, ch, options, "gm")));
const settle = () => new Promise(r => setTimeout(r, 50));

const gm = { id: "gm", isSelf: true, isGM: true };
beforeAll(async () => {
  (await import("../../module/hooks.mjs")).registerHooks();
  Object.assign(game, { user: gm, users: Object.assign([gm], { activeGM: gm, get: () => gm }), scenes: [], time: { worldTime: 0 } });
}, 180_000);

it("«Предыдущий Ход» не выдаёт ОД заново; следующий настоящий Ход — как обычно", async () => {
  const a = fighter("a"), b = fighter("b");
  game.actors = [a, b];
  const combat = game.combat = combatOf("back", a, b);
  await fire(combat, { round: 1, turn: 0 });
  combat.turn = 1;
  await fire(combat, { turn: 1 });
  a.system.actionPoints.value = 0;                 // a потратил ОД в своём Ходу
  combat.turn = 0;
  await fire(combat, { turn: 0 }, { direction: -1 });
  expect(a.system.actionPoints.value).toBe(0);
  combat.turn = 1;
  b.system.actionPoints.value = 0;
  await fire(combat, { turn: 1 }, { direction: 1 });
  expect(b.system.actionPoints.value).toBe(2);
}, 60_000);

it("удалён текущий боец: у следующего начинается Ход (ОД выданы)", async () => {
  const a = fighter("x"), b = fighter("y");
  game.actors = [a, b];
  const combat = game.combat = combatOf("del", a, b);
  await fire(combat, { round: 1, turn: 0 });
  const gone = combat.combatants.splice(0, 1)[0];
  combat.turn = 0;                                 // ядро сдвинуло Ход на «y» без updateCombat
  for (const f of handlers.combatTurnChange) f(combat, { combatantId: gone.id, round: 1, turn: 0 }, { combatantId: "del1", round: 1, turn: 0 });
  await settle();
  await settle();
  expect(b.system.actionPoints.value).toBe(2);
}, 60_000);

it("после F5 МИ карта Ходов заполнена на ready: текущий боец — «прежний» для следующей смены", async () => {
  const a = fighter("f5"), b = fighter("f6");
  game.actors = [a, b];
  const combat = combatOf("reload", a, b);
  game.combats = [combat];
  for (const f of onceReady) f();
  a.system.reactions.value = 1;
  a.system.meleeStance = "aggressive";            // Агрессивная стойка: конец Хода снимает Реакцию
  combat.turn = 1;
  await fire(combat, { turn: 1 });
  expect(a.system.reactions.value).toBe(0);
}, 60_000);
