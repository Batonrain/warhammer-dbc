// test/rules/vital-hazards.test.mjs
//
// Жажда, голод, недосыпание по книге (core-11 п.1.1, «Опасности» стр. 483):
// сутки сверх нормы → тест T с растущим штрафом, провал — урон в
// Характеристики под замком, первая Усталость — под замком потребности.

import "../support/foundry-stub.mjs";
import { resetCaptured, captured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { vitalEvents, vitalDayEvent, vitalFailDamage, sleepQuality, vitalStartDay } from "../../module/rules/vital-hazards.mjs";
import { vitalCharMods, VITALS } from "../../module/constants/vitals.mjs";
import { vitalHazardsClock, sleepWithHours } from "../../module/combat/vital-hazards.mjs";
import { CONDITION_CLOCK_HANDLERS } from "../../module/combat/condition-clock.mjs";
import { fatigueLocks } from "../../module/rules/fatigue-locks.mjs";

const DAY = 86400;
const NS = "warhammer-dbc";

describe("с каких суток", () => {
  it("жажда — 2 нормы, у космодесантника 7", () => {
    expect(vitalStartDay("thirst", {})).toBe(2);
    expect(vitalStartDay("thirst", { isAstartes: true })).toBe(7);
  });
  it("голод — ½ T.b, не меньше суток", () => {
    expect(vitalStartDay("hunger", { tb: 5 })).toBe(2);
    expect(vitalStartDay("hunger", { tb: 1 })).toBe(1);
  });
  it("сон — сутки; Скват/Йигори 3; космодесантник 3 месяца", () => {
    expect(vitalStartDay("sleep", {})).toBe(1);
    expect(vitalStartDay("sleep", { sleepGraceDays: 3 })).toBe(3);
    expect(vitalStartDay("sleep", { isAstartes: true })).toBe(90);
  });
});

describe("что положено на сутки", () => {
  it("жажда: T+0 и Усталость, затем −10 за норму, Усталость один раз", () => {
    expect(vitalDayEvent("thirst", 1, {})).toBeNull();
    expect(vitalDayEvent("thirst", 2, {})).toEqual({ day: 2, mod: 0, fatigue: true });
    expect(vitalDayEvent("thirst", 4, {})).toEqual({ day: 4, mod: -20, fatigue: false });
  });
  it("голод: −5 за каждые 3 дня голодания", () => {
    const ctx = { tb: 4 };
    expect(vitalDayEvent("hunger", 2, ctx)).toEqual({ day: 2, mod: 0, fatigue: true });
    expect(vitalDayEvent("hunger", 4, ctx).mod).toBe(0);
    expect(vitalDayEvent("hunger", 5, ctx).mod).toBe(-5);
    expect(vitalDayEvent("hunger", 8, ctx).mod).toBe(-10);
  });
  it("без сна: T−10×суток подряд и Усталость каждые сутки", () => {
    expect(vitalDayEvent("sleep", 1, {})).toEqual({ day: 1, mod: -10, fatigue: true });
    expect(vitalDayEvent("sleep", 3, {})).toEqual({ day: 3, mod: -30, fatigue: true });
  });
});

describe("сутки, пересечённые отрезком", () => {
  it("прыжок на 5 суток без воды — тесты на 2-е…5-е", () => {
    const ev = vitalEvents("thirst", 0, { from: 0, to: 5 * DAY }, {});
    expect(ev.map(e => e.day)).toEqual([2, 3, 4, 5]);
    expect(ev[0].at).toBe(2 * DAY);
  });
  it("тот же отрезок дважды не даёт повтора", () => {
    const a = vitalEvents("thirst", 0, { from: 0, to: 2.5 * DAY }, {});
    const b = vitalEvents("thirst", 0, { from: 2.5 * DAY, to: 2.9 * DAY }, {});
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(0);
  });
  it("отсчёт не начат — ничего", () => {
    expect(vitalEvents("hunger", null, { from: 0, to: 9 * DAY }, { tb: 4 })).toEqual([]);
  });
});

describe("урон за провал", () => {
  it("жажда: 1d5+Провалы в S, T, A, заперт до «Попить»", () => {
    expect(vitalFailDamage("thirst", 3)).toMatchObject({ formula: "1d5+3", keys: ["s", "t", "ag"], portion: { lock: "thirst" } });
  });
  it("голод: 1 во все, 1 за 4 ч, без медитации", () => {
    const d = vitalFailDamage("hunger", 2);
    expect(d.formula).toBe("1");
    expect(d.keys).toHaveLength(9);
    expect(d.portion).toMatchObject({ hours: 4, noMagic: true, lock: "hunger" });
  });
  it("сон: Провалы d5 в W, заперт до 8 ч сна", () => {
    expect(vitalFailDamage("sleep", 2)).toMatchObject({ formula: "2d5", keys: ["wp"], portion: { lock: "sleepW" } });
  });
});

describe("стадии листа без штрафов", () => {
  it("ни одна стадия не даёт −5/−10 к Характеристикам (вопрос 27)", () => {
    for (const v of VITALS) for (const st of v.stages) expect(st.pen).toBe(0);
    expect(Object.values(vitalCharMods({ hunger: 3, thirst: 3, sleep: 3 })).every(n => n === 0)).toBe(true);
  });
});

describe("сон неполной длины", () => {
  it("человек: 8 — полный, 6–7 — короткий, меньше — не засчитан", () => {
    expect(sleepQuality(8)).toBe("full");
    expect(sleepQuality(6)).toBe("short");
    expect(sleepQuality(5)).toBe("tooShort");
  });
  it("Астартес: 3 — полный, 2 — короткий", () => {
    expect(sleepQuality(3, { isAstartes: true })).toBe("full");
    expect(sleepQuality(2, { isAstartes: true })).toBe("short");
  });
});

// ── часы и броски ───────────────────────────────────────────────────────────

function makeActor({ lastDrank = 0, lastFed = null, lastSlept = null, t = 40, fatigue = 0 } = {}) {
  const flags = { [NS]: {} };
  const a = {
    type: "character", name: "Путник", items: [], flags,
    system: {
      fatigue: { value: fatigue, max: 7 },
      vitals: { hunger: 0, thirst: 0, sleep: 0, lastDrank, lastFed, lastSlept },
      characteristics: Object.fromEntries(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]
        .map(k => [k, { total: t, bonus: Math.floor(t / 10) }])),
      conditions: {}, charLoss: {}, charLossAt: {}, charLossPortions: []
    },
    getFlag: (s, k) => flags[s]?.[k],
    update: async data => {
      for (const [path, v] of Object.entries(data)) {
        const parts = path.split(".");
        let node = a;
        for (const p of parts.slice(0, -1)) node = (node[p] ??= {});
        node[parts.at(-1)] = v;
      }
      // Итог Характеристики — с учётом порций (как в расчёте листа).
      for (const k of Object.keys(a.system.characteristics)) {
        const lost = a.system.charLossPortions.filter(p => p.key === k).reduce((s, p) => s + p.amount, 0);
        a.system.characteristics[k].total = t - lost;
      }
    }
  };
  return a;
}

beforeEach(() => { resetCaptured(); captured.dice = []; });

describe("часы: сутки без воды", () => {
  it("обработчик стоит в часах Состояний", () => {
    expect(CONDITION_CLOCK_HANDLERS.some(h => h.id === "vitalHazards")).toBe(true);
  });

  it("провал на 2-е сутки — Усталость под замком жажды, урон в S, T, A под замком", async () => {
    const a = makeActor({ lastDrank: 0 });
    captured.dice = [90, 3];
    await vitalHazardsClock(a, { from: DAY, to: 2 * DAY + 10 });
    expect(fatigueLocks(a)).toEqual({ thirst: 1 });
    const keys = a.system.charLossPortions.map(p => p.key).sort();
    expect(keys).toEqual(["ag", "s", "t"]);
    expect(a.system.charLossPortions.every(p => p.lock === "thirst")).toBe(true);
    expect(captured.chat).toHaveLength(1);
  });

  it("успех — только Усталость, урона нет", async () => {
    const a = makeActor({ lastDrank: 0 });
    captured.dice = [5];
    await vitalHazardsClock(a, { from: DAY, to: 2 * DAY + 10 });
    expect(fatigueLocks(a)).toEqual({ thirst: 1 });
    expect(a.system.charLossPortions).toHaveLength(0);
  });

  it("Саркофаг Дредноута не пьёт — тестов жажды нет", async () => {
    const a = makeActor({ lastDrank: 0 });
    a.items = [{ type: "trait", system: {}, getFlag: () => undefined, name: "x" }];
    const { registerRuleSource, clearRuleSources } = await import("../../module/rules/sources.mjs");
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "t.sarc", effects: [{ kind: "grantFlag", target: "sarcophagus.noFoodWaterAir" }] }]);
    await vitalHazardsClock(a, { from: DAY, to: 3 * DAY });
    clearRuleSources();
    expect(captured.chat).toHaveLength(0);
  });
});

describe("сон заданной длины", () => {
  it("меньше 6 ч — Усталость не снята, а заперта", async () => {
    const a = makeActor({ fatigue: 3, lastSlept: 0 });
    await sleepWithHours(a, 4);
    expect(a.system.fatigue.value).toBe(0);
    expect(fatigueLocks(a)).toEqual({ sleep: 3 });
    expect(a.system.vitals.lastSlept).toBe(0);
  });

  it("6 ч и провал при пробуждении — 1 Усталость под замком, урон в W до 8 ч сна", async () => {
    const a = makeActor({ fatigue: 3, lastSlept: 0 });
    captured.dice = [95];
    await sleepWithHours(a, 6);
    expect(a.system.fatigue.value).toBe(0);
    expect(fatigueLocks(a)).toEqual({ sleep: 1 });
    expect(a.system.charLossPortions[0]).toMatchObject({ key: "wp", lock: "sleepW" });
  });

  it("полноценный сон снимает и замок сна, и урон в W", async () => {
    const a = makeActor({ fatigue: 2 });
    a.flags[NS].fatigueLocks = { sleep: 1 };
    a.system.charLossPortions = [{ key: "wp", amount: 3, hours: 1, until: 0, at: 0, lock: "sleepW" }];
    await sleepWithHours(a, 8);
    expect(fatigueLocks(a)).toEqual({});
    expect(a.system.charLossPortions[0].lock).toBeUndefined();
    expect(a.system.fatigue.value).toBe(0);
  });
});

// Ревью core-11 (Б2): старая метка «Попил» — не догонять пропущенное.
import { staleVitalMark } from "../../module/combat/vital-hazards.mjs";
describe("старая метка потребности", () => {
  it("порог пройден до отрезка и часы о нём молчали — старая", () => {
    expect(staleVitalMark("thirst", 0, 30 * DAY, {}, undefined)).toBe(true);
  });
  it("часы уже отчитывались в этом эпизоде — не старая (жажда продолжается)", () => {
    expect(staleVitalMark("thirst", 0, 4 * DAY, {}, 3 * DAY)).toBe(false);
  });
  it("порог ещё не пройден — не старая", () => {
    expect(staleVitalMark("thirst", 0, DAY, {}, undefined)).toBe(false);
  });
  it("метка 30 суток назад: первый сдвиг — отсчёт заново, без тестов", async () => {
    const a = makeActor({ lastDrank: 0 });
    await vitalHazardsClock(a, { from: 30 * DAY, to: 30 * DAY + 600 });
    expect(a.system.vitals.lastDrank).toBe(30 * DAY);
    expect(captured.chat).toHaveLength(0);
  });
});

// Сергей, К-11.1: потребности по Календарю включаются настройкой мира.
describe("настройка мира", () => {
  it("выключено — часы потребностей молчат", async () => {
    const orig = globalThis.game.settings.get;
    globalThis.game.settings.get = (ns, key) => (key === "vitalHazards" ? false : orig?.call(globalThis.game.settings, ns, key));
    try {
      const a = makeActor({ lastDrank: 0 });
      captured.dice = [90, 3];
      await vitalHazardsClock(a, { from: DAY, to: 2 * DAY + 10 });
      expect(captured.chat).toHaveLength(0);
    } finally { globalThis.game.settings.get = orig; }
  });
});
