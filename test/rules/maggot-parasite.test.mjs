// test/rules/maggot-parasite.test.mjs
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import {
  parasiteHostUpdate, scheduleAbandonedHostDeath, isAbandonedHostDeathReady,
  ABANDONED_HOST_DEATH_DURATION, HOST_CHAR_VALUE, HOST_WOUNDS_MAX
} from "../../module/rules/maggot-parasite.mjs";

describe("parasiteHostUpdate", () => {
  // Аудит 25.12: патч писал в characteristics.*.value — такого поля нет, S/T/A не менялись.
  it("на настоящем листе S/T/A становятся 10, Раны.max 7, прочее не тронуто", () => {
    const system = new ACTOR_DATA_MODELS.character({}).toObject();
    for (const k of ["s", "t", "ag", "ws"]) { system.characteristics[k].base = 40; system.characteristics[k].advance = 10; }
    system.characteristics.s.improvement = "improved";
    const patch = parasiteHostUpdate();
    for (const [path, v] of Object.entries(patch)) {
      const keys = path.split(".").slice(1);
      const parent = keys.slice(0, -1).reduce((o, k) => o[k], system);
      expect(keys.at(-1) in parent, path).toBe(true);
      parent[keys.at(-1)] = v;
    }
    const items = []; items.get = () => null;
    WarhammerActor.prototype.prepareDerivedData.call({ type: "character", name: "Носитель", system, items, flags: {}, getFlag: () => undefined });
    expect([system.characteristics.s.total, system.characteristics.t.total, system.characteristics.ag.total]).toEqual([HOST_CHAR_VALUE, HOST_CHAR_VALUE, HOST_CHAR_VALUE]);
    expect(system.characteristics.ws.total).toBe(50);
    expect(patch["system.wounds.max"]).toBe(HOST_WOUNDS_MAX);
  });
});

describe("scheduleAbandonedHostDeath / isAbandonedHostDeathReady", () => {
  it("дедлайн — +7ч от текущего worldTime", () => {
    expect(scheduleAbandonedHostDeath(1000)).toBe(1000 + ABANDONED_HOST_DEATH_DURATION);
  });
  it("готово — ровно на дедлайне и позже", () => {
    expect(isAbandonedHostDeathReady(1000, 999)).toBe(false);
    expect(isAbandonedHostDeathReady(1000, 1000)).toBe(true);
    expect(isAbandonedHostDeathReady(1000, 5000)).toBe(true);
  });
  it("нет дедлайна — не готово, не падает", () => {
    expect(isAbandonedHostDeathReady(null, 999999)).toBe(false);
    expect(isAbandonedHostDeathReady(undefined, 999999)).toBe(false);
  });
});
