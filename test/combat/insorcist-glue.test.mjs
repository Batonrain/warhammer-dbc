// Аудит 32: Инзорцист, Foundry-обвязка (combat/insorcist.mjs,
// combat/insorcist-warp.mjs) — ветки, которые пишут в актора и оружие:
// Печать Имени (эффект T −Inf.b, ритуал по Ходам, освобождение), Инзорцизм
// (призыв, урон в голову, запрет после изгнания, истечение срока), Мимолётная
// Одержимость (оружие туда и обратно), Чёрная Рука (флаги борьбы и отпора).
// Арифметика печатей покрыта в insorcist-talents.test; карточки, диалоги,
// призыв и вселение подменены — проверяется, ЧТО и КОГДА пишется.
import { describe, it, expect, vi, beforeEach } from "vitest";
import "../support/foundry-stub.mjs";

const ask = { select: [], checks: [] };
const env = { encounter: false, dist: null, targets: [], step: null };

vi.mock("../../module/combat/psyker-elite-common.mjs", () => ({
  askSelect: vi.fn(async () => ask.select.shift()),
  askChecks: vi.fn(async () => ask.checks),
  infoCard: vi.fn(async () => {}),
  actorsDistance: vi.fn(() => env.dist),
  targetedActors: vi.fn(() => env.targets)
}));
vi.mock("../../module/combat/action-economy.mjs", () => ({
  spendActionPoints: vi.fn(async () => true), apCostForActionType: vi.fn(() => 1),
  isEncounterActive: vi.fn(() => env.encounter)
}));
vi.mock("../../module/apps/demon-summon.mjs", () => ({ defaultSpawnDemonFn: vi.fn(async () => {}) }));
vi.mock("../../module/apps/possession-attack.mjs", () => ({ possessHost: vi.fn(async () => 7) }));
vi.mock("../../module/rules/wounds.mjs", () => ({ applyWoundLoss: vi.fn(async () => ({ currentWounds: 12, newWounds: 8 })) }));
vi.mock("../../module/rules/roll-mods.mjs", () => ({ collectTestMods: vi.fn(() => ({ total: 0 })) }));
vi.mock("../../module/rules/possession-attack.mjs", async orig => ({
  ...(await orig()), possessionStep: vi.fn(() => env.step)
}));

const ins = await import("../../module/combat/insorcist.mjs");
const { insorcistOnBanished, insorcistAnchorsDemon } = await import("../../module/combat/insorcist-warp.mjs");
const { defaultSpawnDemonFn } = await import("../../module/apps/demon-summon.mjs");
const { applyWoundLoss } = await import("../../module/rules/wounds.mjs");
const { HOUR, DAY, MONTH } = await import("../../module/rules/insorcist-talents.mjs");

const NS = "warhammer-dbc";
const NOW = 1000;

/** Точечный путь как у Foundry update; «-=ключ» удаляет поле. */
function setPath(obj, path, v) {
  const parts = path.split(".");
  const last = parts.pop();
  let o = obj;
  for (const p of parts) o = (o[p] ??= {});
  if (last.startsWith("-=")) delete o[last.slice(2)];
  else o[last] = structuredClone(v);
}

function doc(props) {
  const d = {
    flags: { [NS]: {} }, ...props,
    getFlag: (_ns, k) => d.flags[NS][k],
    setFlag: vi.fn(async (_ns, k, v) => { d.flags[NS][k] = structuredClone(v); }),
    unsetFlag: vi.fn(async (_ns, k) => { delete d.flags[NS][k]; }),
    update: vi.fn(async patch => { for (const [k, v] of Object.entries(patch)) setPath(d, k, v); })
  };
  return d;
}

/** Инзорцист: W 42 (W.b 4). */
function insorcist({ talents = [], seals = [], items = [], effects = [] } = {}) {
  const list = [
    { type: "trait", name: "Name Seal / Печать Имени" },
    { type: "trait", name: "Insorcism / Инзорцизм" },
    ...talents.map(name => ({ type: "talent", name })),
    ...items
  ];
  const a = doc({
    name: "Инзорцист", uuid: "Actor.ins", type: "character",
    system: { characteristics: { wp: { total: 42, bonus: 4 } } },
    items: Object.assign(list, { get: id => list.find(i => i.id === id) }),
    effects: [...effects]
  });
  a.flags[NS].insorcistSeals = structuredClone(seals);
  a.createEmbeddedDocuments = vi.fn(async (_t, data) => { a.effects.push(...data.map((e, i) => effect(`new${i}`, e.flags[NS].insorcistSeal, e))); });
  a.deleteEmbeddedDocuments = vi.fn(async (_t, ids) => { a.effects = a.effects.filter(e => !ids.includes(e.id)); });
  return a;
}
const effect = (id, sealId, data = {}) => ({ id, ...data, getFlag: (_ns, k) => (k === "insorcistSeal" ? sealId : undefined) });
const sealsOf = a => a.flags[NS].insorcistSeals;

/** Печать Inf 45 (Inf.b 4), W демона 50 (W.b 5). */
const seal = (id, name, extra = {}) => ({ id, name, inf: 45, infB: 4, wp: 50, wpb: 5, unnatural: 0, bannedUntil: 0, summonedUntil: 0, ...extra });
const demon = () => doc({
  name: "Bloodletter / Кровопускатель", uuid: "Actor.dmn", type: "daemon",
  system: { characteristics: { inf: { total: 45, bonus: 4 }, wp: { total: 50, bonus: 5 } } }
});

beforeEach(() => {
  ask.select = []; ask.checks = [];
  Object.assign(env, { encounter: false, dist: null, targets: [], step: null });
  vi.mocked(defaultSpawnDemonFn).mockClear();
  vi.mocked(applyWoundLoss).mockClear();
  globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn() } };
  game.time = { worldTime: NOW };
  foundry.utils.randomID = () => "sealid";
});

describe("Печать Имени", () => {
  it("запечатать вне боя: печать в флаге и эффект T −Inf.b с меткой печати", async () => {
    const a = insorcist();
    env.targets = [demon()];
    await ins.useNameSeal(a);
    expect(sealsOf(a)).toMatchObject([{ id: "sealid", name: "Bloodletter / Кровопускатель", inf: 45, infB: 4, wp: 50 }]);
    expect(a.effects).toHaveLength(1);
    expect(a.effects[0].system.changes[0]).toMatchObject({ key: "system.characteristics.t.totalFx", value: -4 });
    expect(a.effects[0].getFlag(NS, "insorcistSeal")).toBe("sealid");
  });
  it("в бою — только ритуал на W.b + Inf.b Ходов, печати ещё нет", async () => {
    const a = insorcist();
    env.targets = [demon()]; env.encounter = true;
    await ins.useNameSeal(a);
    expect(sealsOf(a)).toEqual([]);
    expect(a.flags[NS].insorcistSealRitual).toMatchObject({ targetUuid: "Actor.dmn", left: 8 });
  });
  it("освобождение: снимаются выбранная печать и только её эффект", async () => {
    const a = insorcist({
      seals: [seal("s1", "A / А"), seal("s2", "B / Б")],
      effects: [effect("e1", "s1"), effect("e2", "s2"), effect("e3", undefined)]
    });
    ask.select = ["release"]; ask.checks = ["s1"];
    await ins.useNameSeal(a);
    expect(sealsOf(a).map(s => s.id)).toEqual(["s2"]);
    expect(a.effects.map(e => e.id)).toEqual(["e2", "e3"]);
  });
});

describe("Начало Хода Инзорциста: ритуал Запечатывания", () => {
  it("счёт Ходов идёт; на последнем — печать, ритуал снят", async () => {
    const d = demon();
    globalThis.fromUuid = async uuid => (uuid === d.uuid ? d : null);
    const a = insorcist();
    a.flags[NS].insorcistSealRitual = { targetUuid: d.uuid, seal: seal("s1", d.name), left: 2 };
    await ins.processInsorcistTurnStart(a);
    expect(a.flags[NS].insorcistSealRitual.left).toBe(1);
    expect(sealsOf(a)).toEqual([]);
    await ins.processInsorcistTurnStart(a);
    expect(a.flags[NS].insorcistSealRitual).toBeUndefined();
    expect(sealsOf(a).map(s => s.id)).toEqual(["s1"]);
    expect(a.effects).toHaveLength(1);
  });
  it("демон ушёл дальше W — ритуал сорван, печати нет", async () => {
    const d = demon();
    globalThis.fromUuid = async () => d;
    const a = insorcist();
    a.flags[NS].insorcistSealRitual = { targetUuid: d.uuid, seal: seal("s1", d.name), left: 1 };
    env.dist = 43;   // W 42
    await ins.processInsorcistTurnStart(a);
    expect(a.flags[NS].insorcistSealRitual).toBeUndefined();
    expect(sealsOf(a)).toEqual([]);
    expect(a.effects).toEqual([]);
  });
});

describe("Мимолётная Одержимость", () => {
  it("демон в оружие на W.b Ходов, по истечении оружие прежнее, печать изгнана на W.b + Inf.b часов", async () => {
    const w = doc({
      id: "w1", type: "weapon", name: "Chainsword / Цепной меч",
      system: { equipped: true, weaponProps: [{ key: "primitive" }, { key: "tearing" }], damage: "1d10+2", penetration: 1, daemonWeapon: { bound: false } }
    });
    const a = insorcist({ talents: ["Fleeting Possession / Мимолётная Одержимость"], seals: [seal("s1", "A / А")], items: [w] });
    ask.select = ["weapon", "w1", "s1"];
    await ins.useInsorcism(a);
    expect(w.system).toMatchObject({
      weaponProps: [{ key: "tearing" }, { key: "reinforced" }], damage: "1d10+7", penetration: 6,
      daemonWeapon: { bound: true, demonName: "A / А", demonWb: 5, subdued: true }
    });
    expect(w.flags[NS].fleetingPossession).toMatchObject({ sealId: "s1", turns: 4 });

    w.flags[NS].fleetingPossession.turns = 2;
    await ins.processInsorcistTurnStart(a);
    expect(w.flags[NS].fleetingPossession.turns).toBe(1);
    expect(w.system.daemonWeapon.bound).toBe(true);

    await ins.processInsorcistTurnStart(a);
    expect(w.system).toMatchObject({
      weaponProps: [{ key: "primitive" }, { key: "tearing" }], damage: "1d10+2", penetration: 1,
      daemonWeapon: { bound: false, demonName: "", demonWb: 0 }
    });
    expect(w.flags[NS].fleetingPossession).toBeUndefined();
    expect(sealsOf(a)[0].bannedUntil).toBe(NOW + 8 * HOUR);
  });
});

describe("Инзорцизм: призыв и изгнание", () => {
  it("призыв: демон Миньоном, срок W.b суток в печати, Inf 31+ — урон в голову", async () => {
    const a = insorcist({ seals: [seal("s1", "A / А"), seal("s2", "B / Б")] });
    ask.select = ["summon", "s1"];
    await ins.useInsorcism(a);
    expect(defaultSpawnDemonFn).toHaveBeenCalledWith("A / А", "Actor.ins", { asMinion: true });
    expect(sealsOf(a).map(s => s.summonedUntil)).toEqual([NOW + 4 * DAY, 0]);
    expect(applyWoundLoss).toHaveBeenCalledWith(a, 4);
  });
  it("Демоническое Ополчение: свита призывается не Миньоном и тоже получает срок; больше Inf.b — отказ", async () => {
    const seals = [seal("s1", "A / А", { infB: 1 }), seal("s2", "B / Б"), seal("s3", "C / В")];
    const a = insorcist({ talents: ["Daemonic Levy / Демоническое Ополчение"], seals });
    ask.select = ["summon", "s1"]; ask.checks = ["s2", "s3"];
    await ins.useInsorcism(a);
    expect(defaultSpawnDemonFn).not.toHaveBeenCalled();
    expect(sealsOf(a).map(s => s.summonedUntil)).toEqual([0, 0, 0]);

    ask.select = ["summon", "s1"]; ask.checks = ["s3"];
    await ins.useInsorcism(a);
    expect(defaultSpawnDemonFn.mock.calls.map(c => [c[0], c[2].asMinion])).toEqual([["A / А", true], ["C / В", false]]);
    expect(sealsOf(a).map(s => s.summonedUntil)).toEqual([NOW + 4 * DAY, 0, NOW + 4 * DAY]);
  });
  it("изгнанного не призвать до срока", async () => {
    const a = insorcist({ seals: [seal("s1", "A / А", { bannedUntil: NOW + 1 })] });
    ask.select = ["summon", "s1"];
    await ins.useInsorcism(a);
    expect(defaultSpawnDemonFn).not.toHaveBeenCalled();
    expect(sealsOf(a)[0].summonedUntil).toBe(0);
  });
  it("отметка «экзорцизм»: запрет на W.b + Inf.b месяцев, срок пребывания сброшен", async () => {
    const a = insorcist({ seals: [seal("s1", "A / А", { summonedUntil: NOW + 50 })] });
    ask.select = ["banished", "s1", "severe"];
    await ins.useInsorcism(a);
    expect(sealsOf(a)[0]).toMatchObject({ bannedUntil: NOW + 8 * MONTH, summonedUntil: 0 });
  });
  it("Варп-изгнание призванного (insorcist-warp): печать хозяина по имени получает запрет на часы", async () => {
    const a = insorcist({ seals: [seal("s1", "Bloodletter / Кровопускатель", { summonedUntil: NOW + 50 }), seal("s2", "B / Б")] });
    globalThis.fromUuidSync = uuid => (uuid === a.uuid ? a : null);
    const d = demon();
    d.name = "Кровопускатель";
    d.system.masterUuid = a.uuid;
    await insorcistOnBanished(d);
    expect(sealsOf(a).map(s => [s.bannedUntil, s.summonedUntil])).toEqual([[NOW + 8 * HOUR, 0], [0, 0]]);
    env.dist = 43;
    expect(insorcistAnchorsDemon(d)).toBeNull();
    env.dist = 42;
    expect(insorcistAnchorsDemon(d)).toBe(a);
  });
});

describe("Истечение срока призыва (updateWorldTime)", () => {
  it("снимаются только токены Миньонов этого Инзорциста с истёкшей печатью; печать свободна", async () => {
    const a = insorcist({ seals: [seal("s1", "A / А", { summonedUntil: NOW }), seal("s2", "B / Б", { summonedUntil: NOW + 1 })] });
    const tok = (id, name, master) => ({ id, actor: { name, system: { masterUuid: master } } });
    const scene = {
      tokens: [tok("t1", "A / А", a.uuid), tok("t2", "A / А", "Actor.other"), tok("t3", "B / Б", a.uuid), { id: "t4", actor: null }],
      deleteEmbeddedDocuments: vi.fn(async () => {})
    };
    game.scenes = [scene];
    expect(await ins.processInsorcismExpiry(a, NOW)).toEqual(["A / А"]);
    expect(scene.deleteEmbeddedDocuments).toHaveBeenCalledWith("Token", ["t1"]);
    expect(sealsOf(a).map(s => s.summonedUntil)).toEqual([0, NOW + 1]);
    delete game.scenes;
  });
});

describe("Чёрная Рука", () => {
  const victim = () => doc({ name: "Жертва", uuid: "Actor.victim", system: { characteristics: { wp: { total: 30, bonus: 3 } } }, items: [] });
  it("борьба продолжается — флаг со счётом; отпор — флаг снят, цель закрыта на 24 ч", async () => {
    const a = insorcist({ talents: ["Black Hand / Чёрная Рука"], seals: [seal("s1", "A / А")] });
    env.targets = [victim()]; env.dist = 1;
    env.step = { tally: 2, delta: 2, outcome: "continue" };
    ask.select = ["s1"];
    await ins.useBlackHand(a);
    expect(a.flags[NS].insorcistBlackHand).toEqual({ targetUuid: "Actor.victim", sealId: "s1", tally: 2 });

    env.step = { tally: -5, delta: -7, outcome: "repelled" };
    await ins.useBlackHand(a);   // та же цель: печать из флага, без выбора
    expect(a.flags[NS].insorcistBlackHand).toBeUndefined();
    expect(a.flags[NS].possessionBarred).toEqual({ "Actor-victim": NOW });
  });
});
