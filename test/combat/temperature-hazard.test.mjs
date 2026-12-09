// test/combat/temperature-hazard.test.mjs
//
// Тест на Жару/Холод (wdbc-1rno) — rollTempHazardTest: температура сцены
// (constants/environment.mjs::tempEffect через constants/scene-nexus.mjs)
// как реальный источник теста T, worldTime-кулдаун (тот же приём, что
// Лучевая болезнь), провал даёт +1 Усталости, Бриз освобождает целиком.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { rollTempHazardTest } from "../../module/combat/temperature-hazard.mjs";
import { clearRuleSources, registerRuleSource, getRuleSources } from "../../module/rules/sources.mjs";

function makeActor({ t = 40, fatigue = 0 } = {}) {
  const flags = {};
  const actor = {
    name: "Подставной",
    system: { characteristics: { t: { total: t, bonus: Math.floor(t / 10) }, wp: { bonus: 3 } }, fatigue: { value: fatigue },
      conditions: {}, charLoss: { t: 0 }, charLossAt: {}, charLossPortions: [] },
    items: [],
    getFlag: (_s, k) => flags[k],
    setFlag: async (_s, k, v) => { flags[k] = v; },
    update: async data => {
      for (const [path, v] of Object.entries(data)) {
        const m = path.match(/^flags\.warhammer-dbc\.(.+)$/);
        if (m) {
          const ks = m[1].split(".");
          let n = flags;
          for (const k of ks.slice(0, -1)) n = (n[k] ??= {});
          n[ks.at(-1)] = v;
          continue;
        }
        const parts = path.split(".");
        let node = actor;
        for (const p of parts.slice(0, -1)) node = (node[p] ??= {});
        node[parts.at(-1)] = v;
      }
    }
  };
  return actor;
}

beforeEach(() => {
  resetCaptured();
  globalThis.canvas = { scene: null };
  globalThis.game.scenes = { current: { getFlag: () => null } };
  globalThis.game.time = { worldTime: 0 };
});

describe("rollTempHazardTest", () => {
  it("температура комфортная — тест не нужен, ничего не катается", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 20 }) };
    const actor = makeActor();
    await rollTempHazardTest(actor);
    expect(captured.chat).toHaveLength(0);
  });

  it("экстремальная жара, успех — карточка, Усталость не растёт, таймер выставлен", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) }; // −20 к T, «каждый Ход»
    const actor = makeActor({ t: 90, fatigue: 0 });
    captured.nextRoll = 50; // 90−20=70 порог, 50<=70 успех
    globalThis.game.time.worldTime = 1000;

    await rollTempHazardTest(actor);

    expect(captured.chat).toHaveLength(1);
    expect(captured.chat[0].content).toContain("Успех");
    expect(actor.system.fatigue.value).toBe(0);
    expect(actor.getFlag("warhammer-dbc", "tempHazardTestAt")).toBe(1000);
  });

  // Холод (книга, стр. 483, core-11 п.1.2): «тест Т с модификаторами по
  // усмотрению ГМа… или получить 1 Усталости и Провалы урона в Т». Своей
  // таблицы холода нет (решение Сергея 27.11.2026): модификатор и частоту ГМ
  // вводит в окне Окружения (coldMod/coldFreq).
  it("холод: модификатор ГМа в Пороге, провал — Усталость и Провалы урона в T под замком", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: -30, coldMod: -10 }) };
    const actor = makeActor({ t: 40, fatigue: 0 });
    captured.nextRoll = 55; // Порог 30, провал на 3 степени
    await rollTempHazardTest(actor);
    expect(captured.chat[0].content).toContain("модификатор ГМа");
    expect(actor.getFlag("warhammer-dbc", "fatigueLocks")).toEqual({ cold: 1 });
    expect(actor.system.fatigue.value).toBe(0);
    expect(actor.system.charLossPortions).toEqual([expect.objectContaining({ key: "t", amount: 3, lock: "cold" })]);
  });

  it("холод без частоты — без ожидания между тестами", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: -5 }) };
    const actor = makeActor();
    await actor.setFlag("warhammer-dbc", "tempHazardTestAt", 100);
    globalThis.game.time.worldTime = 101;
    captured.nextRoll = 1;
    await rollTempHazardTest(actor);
    expect(captured.chat).toHaveLength(1);
  });

  it("холод с Усталостью от голода — −20", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: -5 }) };
    const actor = makeActor({ t: 40 });
    await actor.setFlag("warhammer-dbc", "fatigueLocks", { hunger: 1 });
    captured.nextRoll = 30; // 40−20 = 20 → провал
    await rollTempHazardTest(actor);
    expect(captured.chat[0].content).toContain("от голода");
    expect(captured.chat[0].content).toContain("Провал");
  });

  it("жара: провал — Усталость под замком жары, хранимая не растёт", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 45 }) }; // T+0
    const actor = makeActor({ t: 30 });
    captured.nextRoll = 80;
    await rollTempHazardTest(actor);
    expect(actor.getFlag("warhammer-dbc", "fatigueLocks")).toEqual({ heat: 1 });
    expect(actor.system.fatigue.value).toBe(0);
  });

  it("жара с Усталостью от жажды — −20", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 45 }) };
    const actor = makeActor({ t: 40 });
    await actor.setFlag("warhammer-dbc", "fatigueLocks", { thirst: 1 });
    captured.nextRoll = 30;
    await rollTempHazardTest(actor);
    expect(captured.chat[0].content).toContain("от жажды");
    expect(captured.chat[0].content).toContain("Провал");
  });

  it("жара, без сознания — провал добавляет 1d5 урона в T", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 45 }) };
    const actor = makeActor({ t: 30 });
    actor.system.conditions = { unconscious: true };
    captured.dice = [80, 4];
    await rollTempHazardTest(actor);
    captured.dice = null;
    expect(actor.system.charLoss?.t ?? 0).toBe(4);
  });

  it("кулдаун ещё не истёк — предупреждение, тест не катается", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) }; // «каждый Ход» = 6 сек
    const actor = makeActor();
    await actor.setFlag("warhammer-dbc", "tempHazardTestAt", 100);
    globalThis.game.time.worldTime = 103; // прошло 3 сек < 6

    await rollTempHazardTest(actor);

    expect(captured.chat).toHaveLength(0);
    expect(captured.warnings.some(w => w.includes("не время"))).toBe(true);
  });

  it("кулдаун истёк — тест снова доступен", async () => {
    globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) };
    const actor = makeActor();
    await actor.setFlag("warhammer-dbc", "tempHazardTestAt", 100);
    globalThis.game.time.worldTime = 107; // прошло 7 сек >= 6
    captured.nextRoll = 1;

    await rollTempHazardTest(actor);

    expect(captured.chat).toHaveLength(1);
  });

  describe("Сопротивление (Heat) и Закалённый Кокон проходят через сбор модификаторов (3-edc4 п.7, 3-b530)", () => {
    const resistance = spec => ({ type: "talent", name: `Resistance / Сопротивление (${spec})`, system: { specialization: spec } });
    const cocoon = () => ({
      type: "talent", name: "Tempered Cocoon / Закалённый Кокон", system: {},
      flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
        { id: "e", kind: "capability", capabilityKey: "geneseed.core.temperedCocoon" }] }] } }
    });

    it("Resistance (Heat): +10 к Порогу в жару, подпись в карточке", async () => {
      globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) }; // −20
      const actor = makeActor({ t: 50 });
      actor.items = [resistance("Heat")];
      captured.nextRoll = 40; // 50−20+10 = 40 → успех на границе (без Таланта 30 — провал)
      await rollTempHazardTest(actor);
      expect(captured.chat[0].content).toContain("Сопротивление (Heat)");
      expect(captured.chat[0].content).toContain("Успех");
    });

    it("Закалённый Кокон: +10 и Преимущество — два броска, лучший", async () => {
      globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) };
      const actor = makeActor({ t: 50 });
      actor.items = [cocoon()];
      captured.dice = [90, 35]; // Порог 50−20+10 = 40: первый 90 провал, второй 35 успех → лучший 35
      await rollTempHazardTest(actor);
      const html = captured.chat[0].content;
      expect(html).toContain("Закалённый Кокон");
      expect(html).toContain("90 и 35");
      expect(html).toContain("Успех");
      captured.dice = null;
    });

    it("без Кокона бросок один", async () => {
      globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) };
      const actor = makeActor({ t: 50 });
      captured.dice = [90, 35];
      await rollTempHazardTest(actor);
      expect(captured.chat[0].content).toContain("Провал");
      captured.dice = null;
    });
  });

  describe("Бриз/Breeze (wdbc-1rno) — полный иммунитет", () => {
    const saved = getRuleSources();
    afterEach(() => {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    });

    it("носитель Бриза — тест не катается вовсе, даже в экстремальной температуре", async () => {
      globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) };
      const actor = makeActor();
      clearRuleSources();
      registerRuleSource("test", a => a === actor
        ? [{ id: "test.breeze", when: {}, effects: [{ kind: "grantFlag", target: "mutation.breeze" }] }]
        : []);

      await rollTempHazardTest(actor);

      expect(captured.chat).toHaveLength(0);
      expect(actor.getFlag("warhammer-dbc", "tempHazardTestAt")).toBeUndefined();
    });
  });

  // Burning Body / Пылающее Тело (wdbc-1rno.16): «Персонаж получает иммунитет к
  // экстремальным температурам и эффектам Горения» — и жара, и холод; тест
  // Жары/Холода ему не нужен, как и носителю Бриза.
  describe("Пылающее Тело/Burning Body (wdbc-1rno.16) — иммунитет к экстремальным температурам", () => {
    const saved = getRuleSources();
    afterEach(() => {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    });
    const grantBurning = actor => {
      clearRuleSources();
      registerRuleSource("test", a => a === actor
        ? [{ id: "test.burningBody", when: {}, effects: [{ kind: "grantFlag", target: "mutation.burningBody" }] }]
        : []);
    };

    it.each([["жара", 65], ["холод", -40]])("носитель: %s — тест не катается, усталости нет, таймер не заводится", async (_n, temp) => {
      globalThis.game.scenes.current = { getFlag: () => ({ temp }) };
      const actor = makeActor({ t: 10 });
      grantBurning(actor);
      const infos = [], orig = globalThis.ui.notifications.info;
      globalThis.ui.notifications.info = m => infos.push(String(m));

      try { await rollTempHazardTest(actor); } finally { globalThis.ui.notifications.info = orig; }

      expect(captured.chat).toHaveLength(0);
      expect(actor.system.fatigue.value).toBe(0);
      expect(actor.getFlag("warhammer-dbc", "tempHazardTestAt")).toBeUndefined();
      expect(infos.join(" ")).toMatch(/Пылающее Тело/);
    });

    it("у остальных тот же тест катается как обычно (иммунитет не течёт на других)", async () => {
      globalThis.game.scenes.current = { getFlag: () => ({ temp: 65 }) };
      const owner = makeActor();
      const other = makeActor({ t: 90 });
      grantBurning(owner);
      captured.nextRoll = 50;

      await rollTempHazardTest(other);

      expect(captured.chat).toHaveLength(1);
    });
  });
});

describe("tempLockClock — ушёл из жары / отогрелся (core-11 п.1.2)", () => {
  it("сцена токена больше не жаркая — замок жары переходит в обычную Усталость", async () => {
    const { tempLockClock } = await import("../../module/combat/temperature-hazard.mjs");
    const actor = makeActor({ fatigue: 1 });
    await actor.setFlag("warhammer-dbc", "fatigueLocks", { heat: 2 });
    actor.token = { parent: { getFlag: () => ({ temp: 20 }) } };
    await tempLockClock(actor);
    expect(actor.system.fatigue.value).toBe(3);
    expect(actor.getFlag("warhammer-dbc", "fatigueLocks")).toEqual({ heat: 0 });
    expect(captured.chat[0].content).toContain("покинул жару");
  });

  it("всё ещё в жаре — замок стоит", async () => {
    const { tempLockClock } = await import("../../module/combat/temperature-hazard.mjs");
    const actor = makeActor({ fatigue: 1 });
    await actor.setFlag("warhammer-dbc", "fatigueLocks", { heat: 2 });
    actor.token = { parent: { getFlag: () => ({ temp: 50 }) } };
    await tempLockClock(actor);
    expect(actor.system.fatigue.value).toBe(1);
    expect(captured.chat).toHaveLength(0);
  });
});

describe("tempLockClock — токена нет ни на одной сцене (ревью core-11, В3)", () => {
  it("замок остаётся: где персонаж, система не знает", async () => {
    const { tempLockClock } = await import("../../module/combat/temperature-hazard.mjs");
    const actor = makeActor({ fatigue: 1 });
    await actor.setFlag("warhammer-dbc", "fatigueLocks", { heat: 2 });
    actor.id = "noTok";
    await tempLockClock(actor);
    expect(actor.system.fatigue.value).toBe(1);
  });
});
