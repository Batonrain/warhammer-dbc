// test/apps/ritual-failure-kind.test.mjs
//
// core-8 п.1.1–1.3 (Sahara core-8-m-l, справка Аудита 28.11.2026):
//  1.1 вид Цены Ошибки — отдельное поле предмета (failureKind, решение Сергея,
//      вопрос 19): таблицу провала берёт оно, а не движковый тип;
//  1.2 Отвращение Варпа Завесу не двигает (вопрос 20, «убрать»);
//  1.3 Цена и Отвращение ложатся на лист кнопками (psy-phen-fx).

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { applyRitualItem, buildRitualSkills, ritualFailureKind, perFailMod, WARP_AVERSION }
  from "../../module/constants/rituals.mjs";
import { castRitual } from "../../module/apps/ritual-cast.mjs";
import { parseCostCorruption, cappedCorruptionGain, failureCentersOnAssistant, ritualParticipants,
         aversionFx } from "../../module/rules/ritual-consequences.mjs";
import { runPhenFx } from "../../module/combat/psy-phen-fx.mjs";
import { ritualFailureKindUpdate } from "../../module/migrations/ritual-failure-kind.mjs";

beforeEach(() => { resetCaptured(); globalThis.game.user = {}; });

// I 0: без Навыка порог = I −20 = −20 — на нём посчитаны Провалы бросков ниже.
const actor = (over = {}) => ({ id: "act-1", uuid: "Actor.rit", name: "Каэль Ворн", type: "character",
  system: { characteristics: { int: { total: 0 } }, skills: {}, groupSkills: {} }, ...over });
const baseR = over => ({
  name: "Тест", type: "summon", skillValue: "", testChar: "int", gmMod: -20,
  assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
  numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5, ...over
});
const item = system => ({ id: "r1", name: "Ритуал", getFlag: () => undefined, system });
const helper = (name) => ({ uuid: `Actor.${name}`, name, system: { characteristics: {} } });
const fxOf = html => [...html.matchAll(/data-fx="([^"]*)"/g)].map(m => JSON.parse(m[1].replace(/&quot;/g, '"')));
const uuidsOf = html => [...html.matchAll(/class="wh-psyfx-btn" data-actor-uuid="([^"]*)"/g)].map(m => m[1]);

describe("ritualFailureKind — какой таблицей кончается провал", () => {
  it("поле предмета важнее типа", () => {
    expect(ritualFailureKind({ type: "blessing", failureKind: "aversion" })).toBe("aversion");
    expect(ritualFailureKind({ type: "summon", failureKind: "phenomenon" })).toBe("phenomenon");
  });
  it("пустое или неизвестное поле — по типу, как раньше", () => {
    expect(ritualFailureKind({ type: "summon", failureKind: "" })).toBe("aversion");
    expect(ritualFailureKind({ type: "circle" })).toBe("none");
    expect(ritualFailureKind({ type: "blessing", failureKind: "чушь" })).toBe("phenomenon");
  });
  it("applyRitualItem переносит вид и сбрасывает его у предмета без поля", () => {
    const skills = a => buildRitualSkills(a);
    expect(applyRitualItem(actor(), item({ failureType: "summon", failureKind: "custom" }), skills).failureKind).toBe("custom");
    expect(applyRitualItem(actor(), item({ failureType: "summon" }), skills).failureKind).toBe("");
  });
});

describe("castRitual: вид Цены Ошибки", () => {
  it("Феномен по книге у ритуала типа «Призыв» — Феномен, а не Отвращение (Ритуал Ищейки)", async () => {
    captured.dice = [95, 10];
    const res = await castRitual(baseR({ type: "summon", failureKind: "phenomenon" }), actor());
    expect(res.success).toBe(false);
    const html = captured.chat[0].content;
    expect(html).not.toContain("Отвращение Варпа");
    expect(html).toMatch(/Психический Феномен|Варп-Прорыв/);
  });

  it("Отвращение по книге у ритуала типа «Тёмная молитва» (Ритуал Петиции)", async () => {
    captured.dice = [95, 10];
    await castRitual(baseR({ type: "blessing", failureKind: "aversion" }), actor());
    expect(captured.chat[0].content).toContain("Отвращение Варпа");
  });

  it("«Нет» — никакой таблицы, второго броска нет (Демон-Хранитель)", async () => {
    captured.dice = [95];
    await castRitual(baseR({ type: "summon", failureKind: "none" }), actor());
    expect(captured.rolls.length).toBe(1);
    expect(captured.chat[0].content).not.toContain("wh-ritual-fail");
  });

  it("«Своя» — только текст Цены Ошибки, без таблицы (Создание Фамильяра)", async () => {
    captured.dice = [95];
    await castRitual(baseR({ type: "summon", failureKind: "custom" }), actor(),
      { item: item({ failureCost: "Демон вырывается из-под контроля и нападает на наглеца." }) });
    const html = captured.chat[0].content;
    expect(captured.rolls.length).toBe(1);
    expect(html).not.toContain("wh-ritual-fail");
    expect(html).toContain("Цена ошибки");
    expect(html).toContain("Демон вырывается");
  });

  it("«Прорыв» — сразу таблица Прорыва, даже при малом броске (Темница Плоти)", async () => {
    captured.dice = [95, 1];
    await castRitual(baseR({ type: "summon", failureKind: "peril", gmMod: 50 }), actor());
    expect(captured.chat[0].content).toContain("Варп-Прорыв");
  });
});

describe("Отвращение Варпа: без Завесы, с кнопками", () => {
  it("в таблице нет полей сдвига Завесы", () => {
    expect(WARP_AVERSION.every(r => r.veil === undefined)).toBe(true);
  });

  it("«Нападение» не двигает Завесу и не пишет «Завеса истончается»", async () => {
    // −20 порог, бросок 95 → 12 Провалов, +55; 40+55 = 95 → Нападение.
    captured.dice = [95, 40];
    const shifts = [];
    await castRitual(baseR({ type: "summon", gmMod: 0 }), actor(),
      { veilShiftFn: async (d) => shifts.push(d) });
    const html = captured.chat[0].content;
    expect(html).toContain("Нападение");
    expect(html).not.toContain("Завеса истончается");
    expect(shifts).toEqual([]);
  });

  it("Насмешка — кнопка +1d5 Порчи Ритуалисту", async () => {
    // 10 + 55 = 65 → Насмешка.
    captured.dice = [95, 10];
    await castRitual(baseR({ type: "summon" }), actor());
    const html = captured.chat[0].content;
    expect(html).toContain("Насмешка");
    expect(fxOf(html)).toEqual([expect.objectContaining({ kind: "cor", formula: "1d5", who: "self" })]);
    expect(uuidsOf(html)).toEqual(["Actor.rit"]);
  });

  it("Сражён — урон 2d10 E, Pen 2, Warp Weapon сквозь щиты и 1d10 Порчи", () => {
    const fx = aversionFx(WARP_AVERSION.find(r => r.key === "smitten"));
    expect(fx[0]).toMatchObject({ kind: "damage", formula: "2d10", pen: 2, damageType: "energy", warp: true, ignoreShield: true });
    expect(fx[1]).toMatchObject({ kind: "cor", formula: "1d10" });
  });

  it("книжная оговорка «центрировать на себе или одном из ассистентов» — кнопки на каждого участника", async () => {
    captured.dice = [95, 10];
    const R = baseR({ type: "summon", assistantList: [{ uuid: "Actor.A", actor: helper("Асс") }] });
    await castRitual(R, actor(), { item: item({ failureCost:
      "Неконтролируемый выброс энергии вызывает Отвращение Варпа с модификатором +5 за каждый Провал после первого – Главный Ритуалист может выбрать центрировать его на себе или одном из ассистентов (после броска)." }) });
    expect(uuidsOf(captured.chat[0].content)).toEqual(["Actor.rit", "Actor.Асс"]);
  });

  it("без оговорки — только Ритуалист, даже с ассистентами", async () => {
    captured.dice = [95, 10];
    const R = baseR({ type: "summon", assistantList: [{ uuid: "Actor.A", actor: helper("Асс") }] });
    await castRitual(R, actor(), { item: item({ failureCost: "" }) });
    expect(uuidsOf(captured.chat[0].content)).toEqual(["Actor.rit"]);
  });
});

describe("«Что Посеешь…» — проклятье на Ритуалиста", () => {
  const curseItem = () => item({ conditionsGranted: [{ key: "blinded", level: 1 }] });
  it("пилюли Состояний проклятья подписаны «на Ритуалиста», без ассистентов нет кнопки перенаправления", async () => {
    captured.dice = [95];
    await castRitual(baseR({ type: "curse" }), actor(), { item: curseItem() });
    const html = captured.chat[0].content;
    expect(html).toContain("Проклятье на Ритуалиста");
    expect(html).not.toContain("wh-ritual-curse-redirect");
  });
  it("с ассистентом — кнопка теста Scholastic Lore (Occult) −20", async () => {
    captured.dice = [95];
    const R = baseR({ type: "curse", assistantList: [{ uuid: "Actor.A", actor: helper("Асс") }] });
    await castRitual(R, actor(), { item: curseItem() });
    expect(captured.chat[0].content).toMatch(/wh-ritual-curse-redirect[^>]*data-assistants="Асс"/);
  });
});

describe("Цена успеха: Порча кнопками с потолком", () => {
  const COST = "Все участники, имеющие меньше Cor 60, получают +1d5 Порчи до максимума в 60.";

  it("разбор строк Цены книги", () => {
    expect(parseCostCorruption(COST)).toEqual({ formula: "1d5", cap: 60, eligibleMax: 0, who: "all" });
    expect(parseCostCorruption("Ритуалист получает 1 Порчи до максимума в Cor 60."))
      .toEqual({ formula: "1", cap: 60, eligibleMax: 0, who: "ritualist" });
    expect(parseCostCorruption("Все ритуалисты с Cor 1-75 получают 1d5 Порчи."))
      .toEqual({ formula: "1d5", cap: 0, eligibleMax: 75, who: "all" });
    expect(parseCostCorruption("Ритуалист получит 3d10 урона в W и 1d5 Порчи до максимума в Cor 90."))
      .toMatchObject({ formula: "1d5", cap: 90, who: "ritualist" });
    expect(parseCostCorruption("Все Ритуалисты получают 1 Усталости.")).toBeNull();
  });

  it("потолок и порог", () => {
    expect(cappedCorruptionGain(58, 5, { cap: 60 })).toBe(2);
    expect(cappedCorruptionGain(61, 3, { cap: 60 })).toBe(0);
    expect(cappedCorruptionGain(60, 3, { cap: 60 })).toBe(0);
    expect(cappedCorruptionGain(70, 4, { eligibleMax: 75 })).toBe(4);
    expect(cappedCorruptionGain(76, 4, { eligibleMax: 75 })).toBe(0);
    expect(cappedCorruptionGain(98, 5)).toBe(2);
  });

  it("карточка: кубик Порчи не брошен в строке, кнопка на каждого участника с потолком 60", async () => {
    captured.dice = [1];
    const R = baseR({ gmMod: 50, assistantList: [{ uuid: "Actor.A", actor: helper("Асс") }] });
    await castRitual(R, actor(), { item: item({ cost: COST }) });
    const html = captured.chat[0].content;
    expect(captured.rolls.length).toBe(1);
    expect(uuidsOf(html)).toEqual(["Actor.rit", "Actor.Асс"]);
    expect(fxOf(html).every(f => f.kind === "cor" && f.cap === 60 && f.formula === "1d5")).toBe(true);
  });

  it("кнопка: ассистент с Cor 58 получает не больше чем до 60, с Cor 61 — ничего", async () => {
    const mk = cor => { const a = { name: "A", uuid: "Actor.x", system: { corruption: { value: cor } },
      update: async d => { a.system.corruption.value = d["system.corruption.value"]; } }; return a; };
    const fx = { kind: "cor", who: "self", formula: "1d5", cap: 60 };
    const a58 = mk(58); captured.dice = [5];
    await runPhenFx(fx, a58);
    expect(a58.system.corruption.value).toBe(60);
    const a61 = mk(61); captured.dice = [];
    await runPhenFx(fx, a61);
    expect(a61.system.corruption.value).toBe(61);
  });

  it("Варпоотвод на кнопке: два броска, берётся меньший", async () => {
    const a = { name: "A", uuid: "Actor.x", system: { corruption: { value: 10 } },
      update: async d => { a.system.corruption.value = d["system.corruption.value"]; } };
    captured.dice = [5, 2];
    await runPhenFx({ kind: "cor", who: "self", formula: "1d5", cap: 60, warprod: true }, a);
    expect(a.system.corruption.value).toBe(12);
  });
});

describe("участники и оговорка о центрировании", () => {
  it("Ритуалист первым, ассистенты без актора пропущены, без повторов", () => {
    const lead = actor();
    const list = [{ actor: helper("Асс") }, { actor: null }, { actor: helper("Асс") }];
    expect(ritualParticipants(lead, list).map(p => [p.name, p.lead])).toEqual([["Каэль Ворн", true], ["Асс", false]]);
  });
  it("оговорка распознаётся с тире и точкой", () => {
    expect(failureCentersOnAssistant("…после первого. Главный Ритуалист может выбрать центрировать его на себе или одном из ассистентов (после броска).")).toBe(true);
    expect(failureCentersOnAssistant("Ритуалист также вызывает Прорыв, центрированный на себе.")).toBe(false);
  });
});

describe("надбавка за Провал и «Феномен за каждый Провал»", () => {
  it("0 — законная надбавка (Ритуал Переполнения), пустое — 5", () => {
    expect(perFailMod(0)).toBe(0);
    expect(perFailMod(10)).toBe(10);
    expect(perFailMod(undefined)).toBe(5);
    expect(perFailMod("")).toBe(5);
  });

  it("Окно в Будущее: 3 Провала — три Феномена без надбавки", async () => {
    // Порог −20 + 50 = 30, бросок 55 → 3 Провала; Феномены 10, 20, 30.
    captured.dice = [55, 10, 20, 30];
    await castRitual(baseR({ type: "blessing", failureKind: "phenomenon", gmMod: 50 }), actor(),
      { item: item({ failureCost: "За каждый Провал на тесте вызывается один Феномен Варпа." }) });
    const html = captured.chat[0].content;
    expect(html.match(/Психический Феномен:/g)).toHaveLength(3);
    expect(html).not.toMatch(/Психический Феномен: \d+ \+/);
  });
});

describe("миграция: вид Цены Ошибки копиям ритуалов на листах", () => {
  const src = (name, failureKind, aversionPerFail = 5) =>
    ({ uuid: `Compendium.warhammer-dbc.rituals.Item.${name}`, name, system: { failureKind, aversionPerFail } });
  const ish = src("Ritual of the Bloodhound / Ритуал Ищейки", "phenomenon");
  const win = src("Окно в Будущее", "phenomenon", 0);
  const byUuid = new Map([ish, win].map(d => [d.uuid, d]));
  const byName = new Map([ish, win].map(d => [d.name, d]));
  const copy = (over = {}) => ({ id: "c1", type: "ritual", name: ish.name, system: { failureKind: "", aversionPerFail: 5 }, ...over });

  it("по источнику компендиума и по имени", () => {
    expect(ritualFailureKindUpdate(copy({ _stats: { compendiumSource: ish.uuid }, name: "Переименован" }), byUuid, byName))
      .toEqual({ _id: "c1", "system.failureKind": "phenomenon" });
    expect(ritualFailureKindUpdate(copy(), byUuid, byName)).toEqual({ _id: "c1", "system.failureKind": "phenomenon" });
  });
  it("надбавка 0 по книге заменяет умолчание 5, ручную правку не трогает", () => {
    expect(ritualFailureKindUpdate(copy({ name: win.name }), byUuid, byName))
      .toEqual({ _id: "c1", "system.failureKind": "phenomenon", "system.aversionPerFail": 0 });
    expect(ritualFailureKindUpdate(copy({ name: win.name, system: { failureKind: "", aversionPerFail: 10 } }), byUuid, byName))
      .toEqual({ _id: "c1", "system.failureKind": "phenomenon" });
  });
  it("уже проставленный вид, свой ритуал МИ и не-ритуал — без правки", () => {
    expect(ritualFailureKindUpdate(copy({ system: { failureKind: "aversion" } }), byUuid, byName)).toBeNull();
    expect(ritualFailureKindUpdate(copy({ name: "Свой ритуал" }), byUuid, byName)).toBeNull();
    expect(ritualFailureKindUpdate(copy({ type: "talent" }), byUuid, byName)).toBeNull();
  });
});
