// test/combat/enunciation.test.mjs
//
// core-9 п.3 (стр. 436): Энунция — допуск по шести наборам, раз в Раунд, без
// теста; цена 1 R в голову и по 1 в I и F, демону вдвое; Сила Имён отменяет урон.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, beforeAll } from "vitest";
import { enunciationQualifies, enunciationAllowedThisRound, isEnunciationDaemon, enunciationData, enunciationFromPower, enunciationManifestOpts, isEnunciation } from "../../module/rules/enunciation.mjs";
import { speakEnunciation } from "../../module/combat/enunciation.mjs";

const ch = t => ({ total: t, bonus: Math.floor(t / 10) });
const talent = name => ({ type: "talent", name, system: {} });

function speaker({ fel = 50, int = 30, ling = "veteran", trade = null, items = [], type = "character" } = {}) {
  const flags = {};
  const system = {
    characteristics: { fel: ch(fel), int: ch(int), wp: ch(40) },
    groupSkills: { linguistics: ling ? [{ specKey: "low", rank: ling }] : [], trade: trade ? [{ specKey: "linguist", rank: trade }] : [] },
    wounds: { value: 12, max: 12, critical: 0 }, charLoss: {}
  };
  const a = { uuid: "Actor.s", name: "Оратор", type, system, items, flags: { "warhammer-dbc": flags },
    getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
    updates: [], update: async d => { a.updates.push(d); if ("system.wounds.value" in d) system.wounds.value = d["system.wounds.value"]; } };
  return a;
}
// Энунциация — копия психосилы с флагом (решение Сергея 28.11: «шаблон психосилы»).
const phrase = cost => ({ name: "Энунциация: Огненный Шторм", type: "psychicPower", system: {},
  flags: { "warhammer-dbc": { enunciation: { sourceName: "Огненный Шторм", successes: 3, epr: 6, cost } } } });
let manifested = [];
const manifest = async (a, item, opts) => { manifested.push(opts); };

// Тяжёлые динамические импорты «Произнести» (экономика действий, урон в Характеристики) —
// заранее, иначе под общей нагрузкой первый тест упирается в 20 с.
beforeAll(async () => {
  // По очереди: параллельный import() взаимосвязанного графа модулей в vite-node зависает.
  await import("../../module/combat/kenetai-state.mjs");
  await import("../../module/rules/wounds.mjs");
  await import("../../module/combat/char-damage.mjs");
  await import("../../module/combat/warp-instability.mjs");
}, 120000);

beforeEach(() => { resetCaptured(); globalThis.game.combat = undefined; manifested = []; });

describe("допуск", () => {
  it("F 50 + Linguistics +20 — да; F 45 + Linguistics +20 без Mimic — нет; с Mimic — да", () => {
    expect(enunciationQualifies(speaker({ fel: 50 }))?.label).toContain("F 50");
    expect(enunciationQualifies(speaker({ fel: 45 }))).toBeNull();
    const withMimic = speaker({ fel: 45, items: [talent("Mimic / Подражатель")] });
    expect(enunciationQualifies(withMimic, (a, n) => a.items.some(i => i.name.startsWith(n)))?.label).toContain("Mimic");
  });
  it("I 60 + Trade (Linguist) +10 — да", () => {
    expect(enunciationQualifies(speaker({ fel: 20, ling: null, int: 60, trade: "trained" }))?.label).toContain("I 60");
  });
  it("раз в Раунд; вне боя без ограничения", () => {
    expect(enunciationAllowedThisRound("c:1", "c:1")).toBe(false);
    expect(enunciationAllowedThisRound("c:1", "c:2")).toBe(true);
    expect(enunciationAllowedThisRound("c:1", null)).toBe(true);
  });
  it("демон — да; Одержимый — как человек", () => {
    expect(isEnunciationDaemon({ type: "daemon", system: {} })).toBe(true);
    expect(isEnunciationDaemon({ type: "character", system: { possessed: true, isDaemon: true } })).toBe(false);
  });
  it("данные с умолчаниями и потолком эPR 20", () => {
    expect(enunciationData({ flags: { "warhammer-dbc": { enunciation: { epr: 30 } } } })).toEqual({ epr: 20, successes: 1, variantIdx: -1, profileIdx: -1, cost: "1", sourceName: "" });
  });
});

describe("«Произнести»", () => {
  it("цена: 1 R в голову и по 1 в I и F; карточка с Успехами и эPR", async () => {
    const a = speaker();
    const item = { ...phrase("1"), parent: a };
    captured.dice = [1];
    await speakEnunciation(item, { named: false, manifest });
    expect(a.system.wounds.value).toBe(11);
    expect(captured.chat.at(-1).content).toContain("Огненный Шторм");
    expect(manifested.at(-1)).toMatchObject({ mPR: 6, freeAction: true, enunciation: { deg: 3, epr: 6 } });
  });
  it("Сила Имён — урона нет", async () => {
    const a = speaker();
    await speakEnunciation({ ...phrase("1"), parent: a }, { named: true, manifest });
    expect(a.system.wounds.value).toBe(12);
    expect(captured.chat.at(-1).content).toContain("Сила Имён");
  });
  it("без допуска — отказ без урона", async () => {
    const a = speaker({ fel: 30 });
    expect(await speakEnunciation({ ...phrase("1"), parent: a }, { named: false, manifest })).toBeTruthy();
    expect(a.system.wounds.value).toBe(12);
  });
  it("вторая в том же Раунде запрещена", async () => {
    globalThis.game.combat = { id: "c", round: 2, started: true, combatants: [] };
    const a = speaker();
    a.flags["warhammer-dbc"].enunciationRound = "c:2";
    expect(await speakEnunciation({ ...phrase("1"), parent: a }, { named: true, manifest })).toBeTruthy();
    a.flags["warhammer-dbc"].enunciationRound = "c:1";
    expect(await speakEnunciation({ ...phrase("1"), parent: a }, { named: true, manifest })).toBeUndefined();
    expect(a.flags["warhammer-dbc"].enunciationRound).toBe("c:2");
    globalThis.game.combat = undefined;
  });
});

describe("окно «Сила Имён» закрыто крестиком — Энунциация не произнесена", () => {
  it("ни урона, ни метки Раунда", async () => {
    const a = speaker();
    const prev = foundry.applications.api.DialogV2.confirm;
    foundry.applications.api.DialogV2.confirm = async () => null;
    globalThis.game.combat = { id: "c", round: 1, started: true, combatants: [] };
    try {
      expect(await speakEnunciation({ ...phrase("1"), parent: a }, { manifest })).toBe("отменено");
      expect(manifested).toEqual([]);
      expect(a.system.wounds.value).toBe(12);
      expect(a.flags["warhammer-dbc"].enunciationRound).toBeUndefined();
    } finally { foundry.applications.api.DialogV2.confirm = prev; globalThis.game.combat = undefined; }
  });
});

describe("Энунциация из психосилы: шаблон с зафиксированными числами", () => {
  const power = { _id: "p1", name: "Огненный Шторм", type: "psychicPower", system: { cost: 300, sustainCost: 2, isSustained: true, discipline: "pyromancy" }, flags: {} };
  it("копия без опыта и без цены поддержания, числа в флаге, эPR в пределах 1–20", () => {
    const d = enunciationFromPower(power, { epr: 25, successes: 4, cost: "1d5+1" });
    expect(d._id).toBeUndefined();
    expect(d.name).toBe("Энунциация: Огненный Шторм");
    expect(d.system).toMatchObject({ cost: 0, sustainCost: 0, isSustained: false, discipline: "pyromancy" });
    expect(d.flags["warhammer-dbc"].enunciation).toMatchObject({ epr: 20, successes: 4, cost: "1d5+1", sourceName: "Огненный Шторм" });
    expect(isEnunciation(d)).toBe(true);
    expect(isEnunciation(power)).toBe(false);
    expect(power.system.cost).toBe(300);
  });
  it("опции манифестации: без теста, свободно, заданные Успехи и эPR", () => {
    const o = enunciationManifestOpts(phrase("1"));
    expect(o).toMatchObject({ mPR: 6, mode: "normal", freeAction: true, enunciation: { deg: 3, epr: 6 } });
  });
});
