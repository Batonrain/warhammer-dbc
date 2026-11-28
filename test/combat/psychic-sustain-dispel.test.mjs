// test/combat/psychic-sustain-dispel.test.mjs
//
// Поддержание (книга стр. 289, core-5 п.7г): «тPR < 0 — все поддерживаемые
// развеиваются»; силы, манифестированные через Медитацию, развеиваются при
// Оглушении (не от Ступора).

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { overstretchedTriggered, stunDropTriggered, dropSustainOnOverstretch, dropMeditationOnStun, MEDITATION_SUSTAIN_FLAG }
  from "../../module/combat/psychic-sustain.mjs";

const NS = "warhammer-dbc";
const power = (name, { sustained = true, meditation = false } = {}) => {
  const flags = { [NS]: meditation ? { [MEDITATION_SUSTAIN_FLAG]: true } : {} };
  const it = { id: name, name, type: "psychicPower", flags, system: { isSustained: sustained, effects: {} },
    getFlag: (s, k) => flags[s]?.[k],
    update: async d => { if ("system.isSustained" in d) it.system.isSustained = d["system.isSustained"]; return d; } };
  return it;
};
const actor = (items, cr = 1) => ({ name: "Псайкер", items, system: { psyker: { rating: 3, currentRating: Math.max(0, cr), rawRating: cr } } });

beforeEach(resetCaptured);

describe("тPR < 0 — все поддерживаемые развеиваются", () => {
  it("триггер только при отрицательном тPR и поддержании", () => {
    expect(overstretchedTriggered(actor([power("A")], -1))).toBe(true);
    expect(overstretchedTriggered(actor([power("A")], 0))).toBe(false);
    expect(overstretchedTriggered(actor([power("A", { sustained: false })], -1))).toBe(false);
    const notPsyker = actor([power("A")], -1); notPsyker.system.psyker.rating = 0;
    expect(overstretchedTriggered(notPsyker)).toBe(false);
  });
  it("развеивает все и пишет карточку", async () => {
    const a = actor([power("A"), power("B")], -1);
    const names = await dropSustainOnOverstretch(a);
    expect(names).toEqual(["A", "B"]);
    expect(a.items.every(i => !i.system.isSustained)).toBe(true);
    expect(captured.chat.at(-1).content).toContain("тPR ниже нуля");
  });
});

describe("Медитация — развеивается при Оглушении", () => {
  it("триггер — Оглушён, не Ступор", () => {
    expect(stunDropTriggered({ system: { conditions: { stunned: true } } })).toBe(true);
    expect(stunDropTriggered({ system: { conditions: { stupor: true } } })).toBe(false);
  });
  it("снимает только силы с меткой Медитации", async () => {
    const a = actor([power("Med", { meditation: true }), power("Plain")]);
    const names = await dropMeditationOnStun(a);
    expect(names).toEqual(["Med"]);
    expect(a.items[1].system.isSustained).toBe(true);
  });
});

import { sameNameSustainOnTarget } from "../../module/combat/psychic-sustain.mjs";
describe("одноимённые силы на одной цели не складываются", () => {
  const p = (name, target, on = true) => ({ type: "psychicPower", name, system: { isSustained: on, sustainedTargetUuid: target } });
  it("находит ту же силу на той же цели, не другую и не на другой цели", () => {
    const me = p("Щит / Shield", "Actor.t1");
    const list = [me, p("Щит / Shield", "Actor.t1"), p("Щит / Shield", "Actor.t2"), p("Огонь / Fire", "Actor.t1"), p("Щит / Shield", "Actor.t1", false)];
    expect(sameNameSustainOnTarget(list, me, "Actor.t1")).toHaveLength(1);
    expect(sameNameSustainOnTarget(list, me, "")).toEqual([]);
  });
});
