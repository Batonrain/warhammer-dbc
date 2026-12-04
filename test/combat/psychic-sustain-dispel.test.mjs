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
  it("два одновременных вызова (галочка «Подд.» и хук updateActor) — одна карточка", async () => {
    const a = actor([power("A"), power("B")], -1);
    a.id = "psy1";
    const before = captured.chat.length;
    await Promise.all([dropSustainOnOverstretch(a), dropSustainOnOverstretch(a)]);
    expect(captured.chat.length - before).toBe(1);
  });
});

describe("Медитация — развеивается при Оглушении", () => {
  it("триггер — Оглушён, не Ступор", () => {
    expect(stunDropTriggered({ system: { conditions: { stunned: true } } })).toBe(true);
    expect(stunDropTriggered({ system: { conditions: { stupor: true } } })).toBe(false);
  });
  it("Близнецы (стр. 433): Оглушение на 1 Раунд не срывает, на 2 или продлённое — срывает", () => {
    const st = (stunned, stunnedRounds) => ({ system: { conditions: { stunned, stunnedRounds } } });
    expect(stunDropTriggered({ system: { conditions: { stunned: true, stunnedRounds: 1 } } }, { actor: st(true, 1), twins: true })).toBe(false);
    expect(stunDropTriggered({ system: { conditions: { stunned: true, stunnedRounds: 2 } } }, { actor: st(true, 2), twins: true })).toBe(true);
    expect(stunDropTriggered({ system: { conditions: { stunnedRounds: 3 } } }, { actor: st(true, 3), twins: true })).toBe(true);
    expect(stunDropTriggered({ system: { conditions: { stunnedRounds: 0 } } }, { actor: st(false, 0), twins: true })).toBe(false);
    expect(stunDropTriggered({ system: { conditions: { stunned: true, stunnedRounds: 1 } } })).toBe(true);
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

// Книга стр. 289 (core-5 п.7б): эффект поддерживаемой силы прекращается, если цель
// покидает дальность (вторая дальность — поддержания (П)). Не для «сам», аур,
// «Длительное (X)» и Личного Фокуса; без числовой дальности/токенов — не снимать.
import { sustainRangeExempt, sustainOutOfRange } from "../../module/combat/psychic-sustain.mjs";
describe("выход цели из дальности поддержания", () => {
  const sp = (system, flags = {}) => ({ type: "psychicPower", name: "Сила", flags: { "warhammer-dbc": flags },
    getFlag: (s, k) => flags[k], system: { isSustained: true, sustainedEpr: 3, sustainedTargetUuid: "Actor.t", ...system } });
  it("исключения", () => {
    expect(sustainRangeExempt(sp({ range: "Сам" }))).toBe(true);
    expect(sustainRangeExempt(sp({ range: "PR×0,5м (Аура)" }))).toBe(true);
    expect(sustainRangeExempt(sp({ range: "PR×10м", extraTypes: ["Длительное (3)"] }))).toBe(true);
    // Данные паков: тип силы — ключ "duration", доп. типы — объекты {type, x}.
    expect(sustainRangeExempt(sp({ range: "PR×10м", powerType: "duration" }))).toBe(true);
    expect(sustainRangeExempt(sp({ range: "PR×10м", extraTypes: [{ type: "duration", x: 3 }] }))).toBe(true);
    expect(sustainRangeExempt(sp({ range: "PR×10м", extraTypes: [{ type: "indirect", x: 0 }] }))).toBe(false);
    expect(sustainRangeExempt(sp({ range: "PR×10м" }, { sustainPersonal: true }))).toBe(true);
    expect(sustainRangeExempt(sp({ range: "PR×10м" }))).toBe(false);
  });
  it("вышла за PR×10 м (эPR 3 → 30 м) — да; ближе или без измерения — нет", () => {
    const p = sp({ range: "PR×10м" });
    expect(sustainOutOfRange(p, 31)).toBe(true);
    expect(sustainOutOfRange(p, 20)).toBe(false);
    expect(sustainOutOfRange(p, null)).toBe(false);
    expect(sustainOutOfRange(sp({ range: "Касание" }), 50)).toBe(false);
  });
});

// core-6 п.1: срок психосилы без поддержания — записи активны на срок, по истечении гаснут.
import { clearExpiredPsyTimed } from "../../module/combat/psychic-sustain.mjs";
import { isItemActive } from "../../module/apps/effects.mjs";
describe("срок психосилы без поддержания", () => {
  const timed = st => {
    const flags = { "warhammer-dbc": { psyTimed: st } };
    const it = { id: "t", name: "Сила", type: "psychicPower", flags, effects: [], system: { isSustained: false },
      getFlag: (s, k) => flags[s]?.[k], unsetFlag: async (s, k) => { delete flags[s][k]; }, update: async () => {} };
    return it;
  };
  it("isItemActive: активна, пока срок не вышел", () => {
    globalThis.game.time = { worldTime: 100 };
    globalThis.game.combat = null;
    expect(isItemActive(timed({ unit: "worldTime", expiresAt: 130 }))).toBe(true);
    expect(isItemActive(timed({ unit: "worldTime", expiresAt: 90 }))).toBe(false);
    expect(isItemActive(timed(null))).toBe(false);
  });
  it("clearExpiredPsyTimed снимает только истёкшие и пишет карточку", async () => {
    const done = timed({ unit: "worldTime", expiresAt: 90 }), live = timed({ unit: "worldTime", expiresAt: 500 });
    live.name = "Живая";
    const names = await clearExpiredPsyTimed({ name: "Псайкер", items: [done, live] }, { worldTime: 100, combat: null });
    expect(names).toEqual(["Сила"]);
    expect(done.flags["warhammer-dbc"].psyTimed).toBeUndefined();
    expect(live.flags["warhammer-dbc"].psyTimed).toBeTruthy();
  });
});
