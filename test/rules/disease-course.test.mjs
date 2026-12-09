// test/rules/disease-course.test.mjs
//
// Течение болезни (core-11 п.2, «Болезни» стр. 470–472): тесты по часам,
// утренний урон, банк Успехов и срок, Усталость болезней.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { diseaseTicks, diseaseDamageKeys, diseaseDamageFormula, cureStep, cureWaitSeconds,
  cureByTimeDue, MORNING_OFFSET } from "../../module/rules/disease-course.mjs";
import { diseaseCourseClock, diseaseCureResult } from "../../module/combat/disease-course.mjs";
import { fatigueChangeFields } from "../../module/sheets/tabs/conditions.mjs";
import { fatigueLocks } from "../../module/rules/fatigue-locks.mjs";
import { CONDITION_CLOCK_HANDLERS } from "../../module/combat/condition-clock.mjs";

const H = 3600, DAY = 86400;

describe("когда приходят тесты", () => {
  it("каждые 3 часа от заражения", () => {
    expect(diseaseTicks({ everyHours: 3 }, 1000, { from: 1000, to: 1000 + 10 * H })).toEqual(
      [1000 + 3 * H, 1000 + 6 * H, 1000 + 9 * H]);
  });
  it("отрезок дальше по времени — без повторов", () => {
    expect(diseaseTicks({ everyHours: 3 }, 0, { from: 4 * H, to: 7 * H })).toEqual([6 * H]);
  });
  it("утром каждого дня — 6:00, не раньше заражения", () => {
    const ticks = diseaseTicks({ morning: true }, 10 * H, { from: 10 * H, to: 2 * DAY + 7 * H });
    expect(ticks).toEqual([DAY + MORNING_OFFSET, 2 * DAY + MORNING_OFFSET]);
  });
  it("без частоты — ничего", () => {
    expect(diseaseTicks({}, 0, { from: 0, to: 99 * DAY })).toEqual([]);
  });
});

describe("урон", () => {
  it("Провалы подставляются в формулу", () => {
    expect(diseaseDamageFormula({ formula: "{dof}" }, 3)).toBe("3");
    expect(diseaseDamageFormula({ formula: "1d5" }, 3)).toBe("1d5");
  });
  it("куда: список, «все», Раны", () => {
    expect(diseaseDamageKeys({ keys: "t,wp" })).toEqual(["t", "wp"]);
    expect(diseaseDamageKeys({ keys: "all" })).toHaveLength(9);
    expect(diseaseDamageKeys({ keys: "wounds" })).toEqual(["wounds"]);
  });
});

describe("лечение", () => {
  it("банк копит Успехи и снимает болезнь на 14", () => {
    const sys = { cureMode: "bank", cureBank: 14, cureProgress: 12 };
    const r = cureStep(sys, { success: true, deg: 2 }, 500);
    expect(r).toMatchObject({ cured: true, progress: 14, need: 14 });
    expect(r.patch["system.cureLastAt"]).toBe(500);
  });
  it("провал банка ничего не добавляет", () => {
    expect(cureStep({ cureMode: "bank", cureBank: 14, cureProgress: 3 }, { success: false, deg: 2 }, 0).progress).toBe(3);
  });
  it("срок: каждый Успех — минус сутки", () => {
    const r = cureStep({ cureMode: "days", cureEndsAt: 10 * DAY }, { success: true, deg: 3 }, 0);
    expect(r.patch["system.cureEndsAt"]).toBe(7 * DAY);
    expect(r.daysCut).toBe(3);
  });
  it("раз в сутки — второй тест ждёт", () => {
    expect(cureWaitSeconds({ cureEveryHours: 24, cureLastAt: 100 }, 100 + H)).toBe(23 * H);
    expect(cureWaitSeconds({ cureEveryHours: 24, cureLastAt: 0 }, 100)).toBe(0);
  });
  it("срок вышел — прошла сама", () => {
    expect(cureByTimeDue({ cureMode: "days", cureEndsAt: 100 }, 100)).toBe(true);
    expect(cureByTimeDue({ cureMode: "days", cureEndsAt: 0 }, 100)).toBe(false);
  });
});

// ── болезнь на акторе ───────────────────────────────────────────────────────

function makeDisease(system, id = "dz1") {
  const d = {
    id, type: "disease", name: system.name ?? "Болезнь", deleted: false,
    system: { active: true, periodicTests: [], ...system },
    getFlag: () => undefined,
    update: async data => {
      for (const [p, v] of Object.entries(data)) d.system[p.replace("system.", "")] = v;
    },
    delete: async () => { d.deleted = true; d.parent.items = d.parent.items.filter(x => x !== d); }
  };
  return d;
}

function makeActor(items = [], { fatigue = 0, t = 40 } = {}) {
  const flags = { "warhammer-dbc": {} };
  const a = {
    type: "character", name: "Больной", flags, items: [],
    system: {
      fatigue: { value: fatigue, max: 7 },
      characteristics: Object.fromEntries(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]
        .map(k => [k, { total: t, bonus: Math.floor(t / 10) }])),
      conditions: {}, charLoss: {}, charLossAt: {}, charLossPortions: []
    },
    getFlag: (s, k) => flags[s]?.[k],
    update: async data => {
      for (const [p, v] of Object.entries(data)) {
        const parts = p.split(".");
        let n = a;
        for (const x of parts.slice(0, -1)) n = (n[x] ??= {});
        n[parts.at(-1)] = v;
      }
    }
  };
  for (const i of items) { i.parent = a; a.items.push(i); }
  return a;
}

beforeEach(() => { resetCaptured(); globalThis.game.time = { worldTime: 0 }; });

describe("часы болезни", () => {
  it("обработчик стоит в часах Состояний", () => {
    expect(CONDITION_CLOCK_HANDLERS.some(h => h.id === "diseaseCourse")).toBe(true);
  });

  it("первая встреча — метка заражения ставится сама", async () => {
    const d = makeDisease({ periodicTests: [{ everyHours: 3, char: "t", mod: 0, formula: "{dof}", keys: "t" }] });
    const a = makeActor([d]);
    await diseaseCourseClock(a, { from: 500, to: 600 });
    expect(d.system.infectedAt).toBe(500);
  });

  it("Гниль Нургла: утром 1d5 урона в T без теста", async () => {
    const d = makeDisease({ infectedAt: 1, periodicTests: [{ morning: true, char: "", formula: "1d5", keys: "t" }] });
    const a = makeActor([d]);
    captured.dice = [4];
    await diseaseCourseClock(a, { from: H, to: DAY });
    expect(a.system.charLoss.t).toBe(4);
    expect(captured.chat).toHaveLength(1);
  });

  it("Смертельная: провал — Провалы урона в T под замком болезни", async () => {
    const d = makeDisease({ infectedAt: 1, periodicTests: [{ everyHours: 24, char: "t", mod: 0, formula: "{dof}", keys: "t", locked: true }] });
    const a = makeActor([d]);
    captured.dice = [62]; // Порог 40 → провал на 3
    await diseaseCourseClock(a, { from: H, to: DAY + 10 });
    expect(a.system.charLossPortions).toEqual([expect.objectContaining({ key: "t", amount: 3, lock: "disease:dz1" })]);
  });

  it("срок вышел — болезнь снята, запертый урон оттаял", async () => {
    const d = makeDisease({ cureMode: "days", cureEndsAt: 100, infectedAt: 1 });
    const a = makeActor([d]);
    a.system.charLossPortions = [{ key: "t", amount: 2, hours: 1, until: 0, at: 0, lock: "disease:dz1" }];
    await diseaseCourseClock(a, { from: 50, to: 150 });
    expect(d.deleted).toBe(true);
    expect(a.system.charLossPortions[0].lock).toBeUndefined();
  });

  it("выключенная болезнь не тикает", async () => {
    const d = makeDisease({ active: false, infectedAt: 1, periodicTests: [{ everyHours: 1, char: "", formula: "1", keys: "t" }] });
    const a = makeActor([d]);
    await diseaseCourseClock(a, { from: 0, to: 10 * H });
    expect(a.system.charLoss.t ?? 0).toBe(0);
  });
});

describe("тест лечения", () => {
  it("банк набран — болезнь снята", async () => {
    const d = makeDisease({ cureMode: "bank", cureBank: 2, cureProgress: 1 });
    const a = makeActor([d]);
    const line = await diseaseCureResult(a, d, { success: true, deg: 1 });
    expect(line).toContain("2/2");
    expect(d.deleted).toBe(true);
  });
});

describe("Усталость болезней", () => {
  it("Лёгкая — 1 неснимаемая Усталость, пока действует", () => {
    const a = makeActor([makeDisease({ fatigueLock: 1 })]);
    expect(fatigueLocks(a)).toEqual({ "disease:dz1": 1 });
  });
  it("Гниль Нургла — последний уровень не снимается", () => {
    const a = makeActor([makeDisease({ fatigueKeepLast: true })], { fatigue: 2 });
    expect(fatigueChangeFields(a, 0).value).toBe(1);
  });
  it("Вздох Смерти — не снимается ничем", () => {
    const a = makeActor([makeDisease({ fatigueNoRemoval: true })], { fatigue: 3 });
    expect(fatigueChangeFields(a, 0).value).toBe(3);
  });
  it("Вздох Смерти — вместо обморока смерть", () => {
    const a = makeActor([makeDisease({ faintIsDeath: true })], { fatigue: 7 });
    const res = fatigueChangeFields(a, 8); // порог T.b+W.b = 4+4
    expect(res.deathInstead).toBe(true);
    expect(res.fields["system.conditions.unconscious"]).toBeUndefined();
  });
});

describe("данные паков", () => {
  const ROOT = "packs-src/diseases";
  const all = fs.readdirSync(ROOT).flatMap(d => fs.readdirSync(path.join(ROOT, d))
    .filter(f => f.endsWith(".json") && f !== "_Folder.json").map(f => JSON.parse(fs.readFileSync(path.join(ROOT, d, f), "utf8"))));
  const find = n => all.find(j => j.name.includes(n)).system;

  it("Гниль Нургла: банк 14 Успехов Medicae−40 раз в сутки, утром 1d5 T", () => {
    const s = find("Гниль Нургла");
    expect(s).toMatchObject({ cureMode: "bank", cureBank: 14, cureMod: -40, cureEveryHours: 24, fatigueKeepLast: true });
    expect(s.periodicTests[0]).toMatchObject({ morning: true, formula: "1d5", keys: "t" });
  });
  it("Чума Неверия: каждые 3 ч T+0, урон в Раны", () => {
    expect(find("Чума Неверия").periodicTests[0]).toMatchObject({ everyHours: 3, char: "t", keys: "wounds" });
  });
  it("Лёгкая и Тяжёлая: неснимаемая Усталость и срок", () => {
    expect(find("Лёгкая")).toMatchObject({ fatigueLock: 1, cureMode: "days", cureDays: "7" });
    expect(all.find(j => j.name.startsWith("Тяж")).system).toMatchObject({ fatigueLock: 1, cureDays: "(1d5+1)*7" });
  });
  it("Тяжёлая: −20 к физическим и без Бега — записями Конструктора", () => {
    const e = all.find(j => j.name.startsWith("Тяж")).flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);
    expect(e.filter(x => x.kind === "testMod" && x.value === -20 && x.modAuto && x.modScope === "char").map(x => x.rerollChar)).toEqual(["ws", "bs", "s", "t", "ag"]);
    // QA прогон 27: −20 и к атакам своей областью. Избегание (Уклонение A, Парирование WS) с 08.12.2026
    // ловит сама область «char» (basedon:), отдельная запись дала бы −40.
    expect(e.filter(x => x.kind === "testMod" && x.modScope !== "char").map(x => x.modScope).sort()).toEqual(["attack"]);
    expect(e.some(x => x.capabilityKey === "movement.noRun")).toBe(true);
  });
});

// Ревью core-11 (В1): сон тоже не обходит правила болезней.
import { fatigueSleep } from "../../module/sheets/tabs/conditions.mjs";
describe("сон и Усталость болезней", () => {
  it("Гниль Нургла: сон оставляет последний уровень", async () => {
    const a = makeActor([makeDisease({ fatigueKeepLast: true })], { fatigue: 3 });
    await fatigueSleep(a);
    expect(a.system.fatigue.value).toBe(1);
  });
  it("Вздох Смерти: сон Усталость не снимает", async () => {
    const a = makeActor([makeDisease({ fatigueNoRemoval: true })], { fatigue: 3 });
    await fatigueSleep(a);
    expect(a.system.fatigue.value).toBe(3);
  });
});
