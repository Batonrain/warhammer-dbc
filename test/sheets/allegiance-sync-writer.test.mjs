// Аудит 30: смена бога демону/Принцу (сигил, тинт токена, псайкерство) пишется
// только у того, кто сменил бога. updateActor стреляет у всех клиентов — без
// фильтра игроки без прав ловили отказ Foundry, а ГМ и владелец писали дважды.
import { describe, it, expect, beforeAll } from "vitest";
import "../support/foundry-stub.mjs";

const handlers = [];
beforeAll(async () => {
  const real = globalThis.Hooks;
  globalThis.Hooks = { ...real, on: (name, fn) => { if (name === "updateActor") handlers.push(fn); } };
  await import("../../module/sheets/daemon-sheet.mjs");
  await import("../../module/sheets/demon-prince-sheet.mjs");
  globalThis.Hooks = real;
}, 120000);   // листы тянут за собой полмодуля

function actor(type) {
  const calls = [];
  return {
    calls,
    type, img: "icons/svg/mystery-man.svg",
    system: { allegiance: "khorne", isPsyker: true },
    prototypeToken: { texture: { src: "custom.webp", tint: "#ff0000" } },
    getActiveTokens: () => [],
    update: async d => { calls.push(d); }
  };
}

describe("смена бога пишется одним клиентом", () => {
  for (const type of ["daemon", "demonPrince"]) {
    it(`${type}: чужой клиент ничего не пишет, сменивший — пишет`, async () => {
      globalThis.game.user = { id: "me" };
      const other = actor(type);
      for (const h of handlers) await h(other, { system: { allegiance: "khorne" } }, {}, "someone-else");
      expect(other.calls).toEqual([]);
      const mine = actor(type);
      for (const h of handlers) await h(mine, { system: { allegiance: "khorne" } }, {}, "me");
      expect(mine.calls.length).toBeGreaterThan(0);
    });
  }
});
