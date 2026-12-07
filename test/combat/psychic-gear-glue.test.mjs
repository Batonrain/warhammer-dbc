// Психическое снаряжение, Foundry-обвязка (аудит 32): кто рядом, что пишется
// в акторов и предметы, когда кнопка отказывает. Решения (rules/psychic-gear.mjs) — в своих тестах.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

const NS = "warhammer-dbc";
const log = { charTests: [], wounds: [], ap: [], writes: [], cards: [] };
let charQueue = [];
let apOk = true;

vi.mock("../../module/combat/condition-ticks.mjs", async orig => ({
  ...(await orig()),
  rollConditionCharTest: vi.fn(async (_a, char, mod) => {
    log.charTests.push([char, mod]);
    return charQueue.shift() ?? { success: true, eff: 50, rv: 1, roll: {} };
  })
}));
vi.mock("../../module/rules/wounds.mjs", async orig => ({
  ...(await orig()),
  applyWoundLoss: vi.fn(async (a, n) => { log.wounds.push([a.name, n]); return { currentWounds: 5, newWounds: 5 - n }; })
}));
vi.mock("../../module/combat/action-economy.mjs", async orig => ({
  ...(await orig()),
  spendActionPoints: vi.fn(async (_a, n) => { log.ap.push(n); return apOk; })
}));
vi.mock("../../module/combat/gm-relay.mjs", async orig => ({
  ...(await orig()),
  writeToTarget: vi.fn(async (t, op) => { log.writes.push([t.name, op]); return true; })
}));
vi.mock("../../module/helpers/test-card.mjs", async orig => ({
  ...(await orig()),
  postTestCard: vi.fn(async (_a, card) => { log.cards.push(card); })
}));
vi.mock("../../module/combat/mech1-rolls.mjs", async orig => ({ ...(await orig()), skillTotalWith: () => 40 }));
vi.mock("../../module/rules/roll-mods.mjs", async orig => ({ ...(await orig()), collectTestMods: () => ({ total: 0, parts: [] }) }));

const pg = await import("../../module/combat/psychic-gear.mjs");

function mkDoc(base) {
  return {
    ...base, flags: { [NS]: { ...(base.flags?.[NS] ?? {}) } }, updates: [],
    async update(u) {
      this.updates.push(u);
      for (const [k, v] of Object.entries(u)) {
        const key = k.slice(NS.length + 7);
        if (key.startsWith("-=")) delete this.flags[NS][key.slice(2)];
        else this.flags[NS][key] = v;
      }
    }
  };
}
function mkActor({ name, items = [], system = {}, flags = {}, isOwner = true, x = null }) {
  const a = mkDoc({ name, uuid: `Actor.${name}`, isOwner, system, flags: { [NS]: flags } });
  a.items = items.map(i => Object.assign(mkDoc(i), { actor: a }));
  if (x != null) {
    a.tokenDoc = { x, y: 0, width: 1, height: 1, actor: a };
    a.getActiveTokens = () => [{ document: a.tokenDoc }];
  }
  return a;
}
const scene = actors => { globalThis.canvas.scene = { grid: { size: 100, distance: 1 }, tokens: actors.map(a => a.tokenDoc) }; };
const M = 100; // px на метр (grid.size 100, distance 1)

// Имена и флаги — packs-src/gear/Мистическое.
const HEART = (q = "common", equipped = true) => ({ type: "gear", name: "Coldfire Heart / Сердце Холодного Пламени",
  system: { worn: "Имплант сердца", equipped, quality: q }, flags: { [NS]: { coldfireHeart: true } } });
const SPARK = (q = "common", active = true) => ({ type: "gear", name: "Spark of Hatred / Искра Ненависти",
  system: { worn: "Шлем / обруч", activatable: true, equipped: true, active, quality: q }, flags: { [NS]: { sparkOfHatred: true } } });
const gearItem = (name, q = "common") => ({ name, type: "gear", system: { quality: q }, flags: {} });

const api = globalThis.foundry.applications.api.DialogV2;
let promptAnswer = null;
const targets = (...as) => { globalThis.game.user = { id: "u1", isGM: false, targets: new Set(as.map(actor => ({ actor }))) }; };

beforeEach(() => {
  resetCaptured();
  for (const k of Object.keys(log)) log[k].length = 0;
  charQueue = [];
  apOk = true;
  promptAnswer = null;
  api.prompt = vi.fn(async cfg => { captured.dialog = cfg; return promptAnswer; });
  targets();
});
afterEach(() => { delete api.prompt; delete globalThis.canvas.scene; });

describe("Сердце Холодного Пламени", () => {
  it("рядом — только чужие тзинчиты с надетым Сердцем в 50 м", () => {
    const caster = mkActor({ name: "Псайкер", x: 0, system: { allegiance: "tzeentch" }, items: [HEART()] });
    const near = mkActor({ name: "Тз40", x: 40 * M, system: { allegiance: "tzeentch" }, items: [HEART()] });
    const far = mkActor({ name: "Тз60", x: 60 * M, system: { allegiance: "tzeentch" }, items: [HEART()] });
    const nurgle = mkActor({ name: "Нурглит", x: 10 * M, system: { allegiance: "nurgle" }, items: [HEART()] });
    const khorne = mkActor({ name: "Кхорнит", x: 10 * M, system: { allegiance: "khorne" }, items: [HEART()] });
    const unworn = mkActor({ name: "Снял", x: 10 * M, system: { allegiance: "tzeentch" }, items: [HEART("common", false)] });
    scene([caster, near, far, nurgle, khorne, unworn]);
    expect(pg.coldfireNear(caster).map(s => s.actor.name)).toEqual(["Тз40"]);
  });

  it("без токена или сцены — никого", () => {
    expect(pg.coldfireNear(mkActor({ name: "Без токена" }))).toEqual([]);
  });

  it("Провал снимает эPR на число Провалов; на нуле остальные тесты не бросаются", async () => {
    const lines = [], rolls = [];
    charQueue = [{ success: false, eff: 30, rv: 95, roll: { r: 1 } }]; // 7 Провалов
    const out = await pg.coldfireDisruption({ name: "П" }, 3, lines, rolls, [{ actor: { name: "A" } }, { actor: { name: "B" } }]);
    expect(out).toBe(0);
    expect(log.charTests).toEqual([["wp", 0]]);
    expect(rolls).toEqual([{ r: 1 }]);
    expect(lines[0]).toContain("сила аннулирована");
  });

  it("успех не трогает эPR, следующий провал — снимает", async () => {
    const lines = [];
    charQueue = [{ success: true, eff: 40, rv: 10, roll: {} }, { success: false, eff: 40, rv: 55, roll: {} }]; // 2 Провала
    const out = await pg.coldfireDisruption({ name: "П" }, 5, lines, [], [{ actor: { name: "A" } }, { actor: { name: "B" } }]);
    expect(out).toBe(3);
    expect(lines).toHaveLength(2);
  });
});

describe("Искра Ненависти", () => {
  const pyro = { system: { discipline: "pyromancy" } };
  const atk = () => ({ props: [{ key: "flame", rating: "" }, { key: "spray" }] });

  it("Flame против псайкера — 3d10, против прочих — 2d10", () => {
    const a = mkActor({ name: "Пиромант", items: [SPARK()] });
    const vsPsyker = atk(), vsMundane = atk();
    expect(pg.sparkPrepare(a, pyro, vsPsyker, { system: { psyker: { rating: 2 } } })?.name).toContain("Spark");
    pg.sparkPrepare(a, pyro, vsMundane, { system: {} });
    expect(vsPsyker.props[0].rating).toBe("3d10");
    expect(vsMundane.props[0].rating).toBe("2d10");
    expect(vsPsyker.props[1]).toEqual({ key: "spray" });
  });

  it("не Пиромантия или Искра выключена — свойства не трогаются", () => {
    const off = mkActor({ name: "П", items: [SPARK("common", false)] });
    const on = mkActor({ name: "П", items: [SPARK()] });
    const a1 = atk(), a2 = atk();
    expect(pg.sparkPrepare(off, pyro, a1, null)).toBeNull();
    expect(pg.sparkPrepare(on, { system: { discipline: "biomancy" } }, a2, null)).toBeNull();
    expect([a1.props[0].rating, a2.props[0].rating]).toEqual(["", ""]);
  });

  it("цена: обычная — Рана, Good — тест Cor+10 спасает, Best — даром; Poor с Феноменом — Тёмный Призыв", async () => {
    const a = mkActor({ name: "Пиромант" });
    const spark = q => ({ system: { quality: q } });
    const lines = [];
    await pg.sparkAfter(a, spark("common"), {}, lines, []);
    expect(log.wounds).toEqual([["Пиромант", 1]]);

    log.wounds.length = 0;
    charQueue = [{ success: true, eff: 50, rv: 10, roll: {} }];
    await pg.sparkAfter(a, spark("good"), {}, lines, []);
    expect(log.charTests).toEqual([["cor", 10]]);
    expect(log.wounds).toEqual([]);

    charQueue = [{ success: false, eff: 50, rv: 90, roll: {} }];
    await pg.sparkAfter(a, spark("good"), {}, lines, []);
    expect(log.wounds).toEqual([["Пиромант", 1]]);

    log.wounds.length = 0; log.charTests.length = 0;
    await pg.sparkAfter(a, spark("best"), {}, lines, []);
    expect([log.wounds, log.charTests]).toEqual([[], []]);

    const poor = [];
    await pg.sparkAfter(a, spark("poor"), { phenomena: true }, poor, []);
    expect(poor.join()).toContain("Тёмный Призыв");
  });
});

describe("Вихревая Подвеска", () => {
  function setup() {
    const ally = mkActor({ name: "Союзник", x: 10 * M });
    const power = (id, name, sustained, tgt = "") => ({ id, uuid: `Item.${id}`, name, type: "psychicPower",
      system: { isSustained: sustained, sustainedTargetUuid: tgt } });
    const e = mkActor({ name: "Далёкий", x: 50 * M, items: [power("pFarTargetNear01", "Щит на союзнике", true, ally.uuid)] });
    const f = mkActor({ name: "Близкий", x: 15 * M, items: [power("pNear0000000002", "Ближняя сила", true), power("pNotSust0000003", "Не поддерживается", false)] });
    const g = mkActor({ name: "Вне радиуса", x: 30 * M, items: [power("pFar00000000004", "Дальняя сила", true)] });
    const me = mkActor({ name: "Носитель", x: 0, system: { characteristics: { wp: { total: 40, bonus: 4 } } },
      items: [gearItem("Vortex Pendant / Вихревая Подвеска")] });
    scene([me, ally, e, f, g]);
    return { pendant: me.items[0], e };
  }

  it("в ½W м: сила рядом или с целью рядом; успех развеивает выбранную", async () => {
    const { pendant, e } = setup();
    promptAnswer = "Item.pFarTargetNear01";
    charQueue = [{ success: true, eff: 20, rv: 5, roll: {} }];
    await pg.useVortexPendant(pendant);
    expect(captured.dialog.content).toContain("Щит на союзнике");
    expect(captured.dialog.content).toContain("Ближняя сила");
    expect(captured.dialog.content).not.toContain("Не поддерживается");
    expect(captured.dialog.content).not.toContain("Дальняя сила");
    expect(log.charTests).toEqual([["wp", -20]]);
    expect(log.writes).toEqual([[e.name, { kind: "vortexDispel", itemId: "pFarTargetNear01" }]]);
  });

  it("нет полного действия — ни теста, ни развеивания", async () => {
    const { pendant } = setup();
    promptAnswer = "Item.pNear0000000002";
    apOk = false;
    expect(await pg.useVortexPendant(pendant)).toContain("полное действие");
    expect(log.charTests).toEqual([]);
    expect(log.writes).toEqual([]);
  });
});

describe("Золотой Глаз", () => {
  it("без Покровительства Тзинча — отказ до траты полудействия", async () => {
    const a = mkActor({ name: "Кхорнит", system: { allegiance: "khorne" }, items: [gearItem("Golden Eye / Золотой Глаз")] });
    expect(await pg.useGoldenEye(a.items[0])).toContain("Тзинча");
    expect(log.ap).toEqual([]);
  });
});

describe("Шип Намтар", () => {
  const thornActor = (q = "common") => mkActor({ name: "Колющий", flags: { usageLimits: { x: 1 } },
    items: [gearItem("Namthar Thorn / Шип Намтар", q),
      { name: "Пистолет", type: "weapon", system: {}, flags: { [NS]: { "mechScript-abc": { t: 1 }, keep: 1 } } }] });

  it("clearCooldowns снимает usageLimits и mechScript-*; повтор — нечего снимать", async () => {
    const a = thornActor();
    await pg.clearCooldowns(a);
    expect(a.updates).toEqual([{ [`flags.${NS}.-=usageLimits`]: null }]);
    expect(a.items[1].updates).toEqual([{ [`flags.${NS}.-=mechScript-abc`]: null }]);
    expect(a.items[1].flags[NS]).toEqual({ keep: 1 });
    await pg.clearCooldowns(a);
    expect(a.updates).toHaveLength(1);
    expect(a.items[1].updates).toHaveLength(1);
  });

  it("две цели — отказ до траты полудействия", async () => {
    const a = thornActor();
    targets(mkActor({ name: "Т1" }), mkActor({ name: "Т2" }));
    expect(await pg.useNamtharThorn(a.items[0])).toContain("одну цель");
    expect(log.ap).toEqual([]);
    expect(a.updates).toEqual([]);
  });

  it("без цели — укол в себя: свои счётчики сняты, урон в Т себе 2d5", async () => {
    const a = thornActor();
    await pg.useNamtharThorn(a.items[0]);
    expect(a.flags[NS].usageLimits).toBeUndefined();
    expect(log.writes.map(([n, op]) => [n, op.kind, op.formula ?? op.amount])).toEqual([["Колющий", "charDamage", "2d5"]]);
  });

  it("чужая цель: счётчики снимает ГМ по запросу, урон 1d5 цели и себе", async () => {
    const a = thornActor();
    const victim = mkActor({ name: "Жертва", isOwner: false, flags: { usageLimits: { y: 1 } } });
    targets(victim);
    await pg.useNamtharThorn(a.items[0]);
    expect(victim.updates).toEqual([]);
    expect(a.flags[NS].usageLimits).toEqual({ x: 1 });
    expect(log.writes.map(([n, op]) => [n, op.kind, op.formula ?? op.amount ?? null]))
      .toEqual([["Жертва", "namtharThorn", null], ["Жертва", "charDamage", "1d5"], ["Колющий", "charDamage", "1d5"]]);
  });

  it("Good: себе ровно 1 урона в Т", async () => {
    const a = thornActor("good");
    targets(mkActor({ name: "Жертва" }));
    await pg.useNamtharThorn(a.items[0]);
    const self = log.writes.find(([n, op]) => n === "Колющий" && op.kind === "charDamage")[1];
    // Число уходит числом, а не формулой: иначе Roll("1") и «1 = 1» в карточке (регулярка без \d).
    expect(self).toMatchObject({ amount: 1 });
    expect(self.formula).toBeUndefined();
  });
});

describe("Кошмароскоп", () => {
  it("цель — сам носитель: отказ до траты полудействия", async () => {
    const a = mkActor({ name: "Носитель", items: [gearItem("Nightmarescope / Кошмароскоп")] });
    targets(a);
    expect(await pg.useNightmarescope(a.items[0])).toContain("одну цель");
    expect(log.ap).toEqual([]);
  });

  it("успех: метка цели = 3×Успехи (Good +5 к тесту), прочие метки целы", async () => {
    const a = mkActor({ name: "Носитель", items: [gearItem("Nightmarescope / Кошмароскоп", "good")],
      flags: { nightmarescopeMarks: [{ uuid: "Actor.Другой", value: 6 }, { uuid: "Actor.Жертва", value: 3 }] } });
    targets(mkActor({ name: "Жертва" }));
    captured.nextRoll = 14; // Предел 40+5 → 4 Успеха
    await pg.useNightmarescope(a.items[0]);
    expect(a.flags[NS].nightmarescopeMarks).toEqual([{ uuid: "Actor.Другой", value: 6 }, { uuid: "Actor.Жертва", value: 12 }]);
  });
});
