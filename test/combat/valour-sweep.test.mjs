// test/combat/valour-sweep.test.mjs — карточка «снова действуют» только о Кузнеце Крови
// (QA прогон 29: снятие Благородства Обязывает Герольда давало её же).
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { sweepValourExpiry } from "../../module/combat/valourous-accord.mjs";

function actor(timed) {
  const flags = { archetypeSuppression: timed };
  const items = []; items.contents = items;
  return { uuid: "Actor.h", name: "Герольд", items, getFlag: (_n, k) => flags[k],
    setFlag: async (_n, k, v) => { flags[k] = v; }, unsetFlag: async (_n, k) => { delete flags[k]; }, flags };
}
let prev;
beforeEach(() => { resetCaptured(); prev = { actors: game.actors, users: game.users, user: game.user, time: game.time, scenes: game.scenes };
  game.user = { id: "gm", isGM: true }; game.users = { activeGM: game.user }; game.time = { worldTime: 1000 }; game.scenes = []; });
afterEach(() => Object.assign(globalThis.game, prev));

describe("sweepValourExpiry", () => {
  it("снятое Благородство Герольда — без карточки Кузнеца", async () => {
    game.actors = [actor({ "Герольд": null })];
    await sweepValourExpiry();
    expect(captured.chat.length).toBe(0);
  });
});
