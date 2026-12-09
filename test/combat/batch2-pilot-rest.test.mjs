// Большой список, пачка 2: манёвры пилота, Ас Оператор на Навыке, переброс «раз в Раунд»,
// Медитация, Предатель, Machine из двух источников, Боевые Жесты.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { maneuverTalentsReady, maneuverFailureHtml, MANEUVER_TALENTS } from "../../module/combat/maneuver-talents.mjs";
import { aceOperatorSkillButtonHtml } from "../../module/combat/ace-operator.mjs";
import { onceLimitKey, parseOnceLimit } from "../../module/rules/once-limit.mjs";
import { selfRerollsOffered } from "../../module/rules/roll-mods.mjs";
import { commitRerollUse } from "../../module/combat/angel-hunters.mjs";
import { meditateChar, betrayMinion } from "../../module/apps/talent-rest.mjs";
import { talentActionsHtml } from "../../module/apps/talent-actions.mjs";
import { situationalRules, BETRAYER_FLAG } from "../../module/rules/situational.mjs";
import { machineOutranked } from "../../module/rules/flesh-is-weak.mjs";
import { commandReachFor } from "../../module/rules/command.mjs";
import { markCapabilityUsed } from "../../module/rules/cooldown.mjs";

function doc(extra = {}) {
  const flags = {};
  return {
    id: "a", uuid: "Actor.a", name: "Герой", items: [], isOwner: true, system: {}, updates: [],
    getFlag: (_n, k) => k.split(".").reduce((o, p) => o?.[p], flags),
    async setFlag(_n, k, v) {
      const p = k.split("."); let o = flags;
      for (const x of p.slice(0, -1)) o = (o[x] ??= {});
      o[p.at(-1)] = v;
    },
    async unsetFlag(_n, k) { delete flags[k]; },
    async update(d) { this.updates.push(d); }, ...extra
  };
}
const talent = name => ({ type: "talent", name, flags: {}, system: {} });
beforeEach(() => { resetCaptured(); globalThis.game.combat = { id: "c", round: 1, turn: 0, turns: [] }; });
afterEach(() => { globalThis.game.combat = undefined; });

describe("Манёвры пилота", () => {
  it("доступны по Таланту и раз в Раунд", async () => {
    const d = doc({ items: [talent("Push the Limit / Преодолеть Предел"), talent("Hold Harder! / Держитесь!")] });
    expect(maneuverTalentsReady(d).map(t => t.bonus)).toEqual([10, 20]);
    await markCapabilityUsed(d, "pilot.pushTheLimit", "round");
    expect(maneuverTalentsReady(d).map(t => t.bonus)).toEqual([20]);
    game.combat.round = 2;
    expect(maneuverTalentsReady(d)).toHaveLength(2);
  });
  it("провал: урон по Провалам и Крит 1d5", async () => {
    const calls = [];
    captured.dice = [3];
    const html = await maneuverFailureHtml({}, MANEUVER_TALENTS, 2, async (_v, n) => { calls.push(n); return { currentValue: 10, newValue: 8 }; });
    expect(calls).toEqual([2]);
    expect(html).toContain("10 → 8");
    expect(html).toContain("1d5 (3)");
    expect(await maneuverFailureHtml({}, [], 2, async () => { throw new Error("не должно вызываться"); })).toBe("");
  });
});

describe("Ас Оператор на карточке Навыка", () => {
  const a = doc({ items: [talent("Ace Operator / Ас Оператор")], system: { characteristics: { ag: { bonus: 4 } } } });
  it("только провал Вождения", () => {
    expect(aceOperatorSkillButtonHtml(a, { skill: "operate", deg: 2 })).toContain('data-kind="skill"');
    expect(aceOperatorSkillButtonHtml(a, { group: "operate", success: true, deg: 2 })).toBe("");
    expect(aceOperatorSkillButtonHtml(a, { skill: "dodge", deg: 2 })).toBe("");
  });
});

describe("переброс записи «раз в Раунд»", () => {
  it("тратится и возвращается в новом Раунде", async () => {
    const limit = onceLimitKey("round", "i1-e1");
    expect(parseOnceLimit(limit)).toEqual({ unit: "round", key: "reroll-i1-e1" });
    expect(parseOnceLimit("angelHunters")).toBeNull();
    const a = doc();
    const r = [{ who: "self", mode: "keepBest", rolls: 2, label: "Видение", limit }];
    expect(selfRerollsOffered(a, r)).toHaveLength(1);
    await commitRerollUse(a, { limit });
    expect(selfRerollsOffered(a, r)).toHaveLength(0);
    game.combat.round = 2;
    expect(selfRerollsOffered(a, r)).toHaveLength(1);
  });
});

describe("Медитация и Предатель", () => {
  it("20 минут — 1 урона в единственную повреждённую Характеристику", async () => {
    const a = doc({ system: { charLoss: { ag: 3 }, characteristics: { ag: { total: 30 } } } });
    expect(await meditateChar(a)).toBe(true);
    expect(a.updates[0]["system.charLoss.ag"]).toBe(2);
    expect(await meditateChar(doc())).toBe(false);
  });
  it("кнопки на листах Талантов", () => {
    expect(talentActionsHtml(talent("Meditation / Медитация"), doc())).toContain("meditateChar");
    expect(talentActionsHtml(talent("Betrayer / Предатель"), doc())).toContain('"betrayer"');
  });
  it("Предатель: Миньон мёртв, +10 ждёт теста Inf", async () => {
    const a = doc();
    const m = doc({ id: "m", uuid: "Actor.m", name: "Слуга", system: { masterUuid: "Actor.a" } });
    globalThis.game.actors = [a, m];
    expect(await betrayMinion(a, async () => ({ id: "m", reward: "inf", replaceable: true }))).toBe(true);
    expect(m.getFlag("x", "deceased")).toBe(true);
    expect(a.getFlag("x", BETRAYER_FLAG)).toBe(10);
    expect(situationalRules(a, { char: "inf" }).find(r => r.id === "situational.betrayer")?.effects[0].value).toBe(10);
    expect(await betrayMinion(a, async () => ({ id: "m" }))).toBe(false);
  });
});

describe("Machine из двух источников", () => {
  it("действует больший рейтинг; при равном — первый; «+» складывается", () => {
    const mk = (id, name, rating) => ({ id, type: "trait", name, system: { rating }, flags: {} });
    const items = [mk("1", "Machine / Машина (2)", 2), mk("2", "Machine / Машина (3)", 3), mk("3", "Machine (+1)", 1)];
    for (const i of items) i.parent = { items };
    expect(items.map(machineOutranked)).toEqual([true, false, false]);
    items[0].system.rating = 3;
    expect(items.map(machineOutranked)).toEqual([false, true, false]);
  });
});

describe("Боевые Жесты", () => {
  it("Оглохшему жестами — Команды, но не Присутствие", () => {
    const deaf = doc({ uuid: "Actor.d", type: "character", system: { conditions: { deafened: true } } });
    const boss = doc({ uuid: "Actor.b", type: "character", items: [talent("Battle Signs / Боевые Жесты")] });
    globalThis.game.actors = [deaf, boss, { type: "squad", system: { posts: { commander: { uuid: "Actor.b" } }, members: [{ uuid: "Actor.d" }] } }];
    const r = commandReachFor("character", "morale", deaf);
    expect(r).toMatchObject({ commands: true, signsOnly: true, presenceApplies: false });
    globalThis.game.actors = [];
  });
});
