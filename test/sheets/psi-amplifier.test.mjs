// test/sheets/psi-amplifier.test.mjs
//
// Psi-Amplifier / Пси-Усилитель (биоимплант Друкхари, warhammer-dbc-hwrg).
// Книга Аэльдари: Ответвления, pdf 189: «+1 эPR … +15 к варп–феноменам и +5 к
// варп–прорывам. Poor.Q: бонус к эPR отсутствует, бонусы до +20 и +10. Good.Q:
// к феноменам +10, к прорывам +5 нивелирует. Best.Q: дефект устранён»; выбор
// «Чистый канал»: бонус к эPR становится +2. «Успокаивающий резонанс: –10 к
// варп–феноменам и прорывам»; «Пси–фильтр: +20 ко всем тестам варп–феноменов и
// прорывов, если персонаж является их источником»; «Скрытый резонанс: Перед
// манифестацией психосилы персонаж может пройти тест W–30 и при успехе сокрыть
// все следы манифестации».
// Имплант — настоящий документ packs-src, числа окна сверены с карточкой.

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { packDocById } from "../support/pack-doc.mjs";
import { executePsychotest, showManifestDialog } from "../../module/sheets/tabs/psychic.mjs";
import { castRitual } from "../../module/apps/ritual-cast.mjs";
import { psiAmplifier } from "../../module/rules/psyker.mjs";
import { rollPeril } from "../../module/combat/rubric-sorcerer.mjs";
import { phenCardFx, runPhenFx } from "../../module/combat/psy-phen-fx.mjs";
import { getPeril, getPhenomenon } from "../../module/constants/psyker-tables.mjs";

const NS = "warhammer-dbc";
const DOC = packDocById("packs-src/implants/Биоимпланты__Друкхари_/Необычные___Сенсорные", "ByFcDeXX3nt9FzEZ");

/** Имплант на листе: качество, выбор Best.Q, флаги установки. */
function amp(quality = "common", { chosen = [], flags = { installed: true } } = {}) {
  return { id: "amp", type: "implant", name: DOC.name, flags: { [NS]: flags },
    system: { ...DOC.system, quality,
      chosenEffects: DOC.system.bestQualityEffects.filter(e => chosen.includes(e.label)) },
    getFlag: (_s, k) => flags[k] };
}

const leadCage = { id: "cage", type: "gear", name: "Lead Cage / Свинцовая Клеть", flags: { [NS]: { leadCage: true } },
  system: { quality: "good" }, getFlag: (_s, k) => (k === "leadCage" ? true : undefined) };

function power(extra = {}) {
  const it = { id: "p1", name: "Взор Варпа / Warp Gaze", type: "psychicPower", uuid: "Item.p1",
    system: { testChar: "wp", powerType: "utility", testMod: 0, ...extra }, updates: [],
    update: async d => { it.updates.push(d); return d; } };
  return it;
}

function actor(items = [], psyker = {}) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  const flags = {};
  return {
    id: "actor-1", name: "Псайкер", uuid: "Actor.actor-1", type: "character", items: list, updates: [],
    getFlag: (s, k) => flags[`${s}.${k}`], setFlag: async (s, k, v) => { flags[`${s}.${k}`] = v; },
    unsetFlag: async (s, k) => { delete flags[`${s}.${k}`]; },
    system: {
      race: "human", fatigue: { value: 0 }, fate: { value: 3, max: 5 },
      psyker: { rating: 9, currentRating: 9, sustain: 0, class: "bound", ...psyker },
      skills: {}, corruption: { value: 0 }, corruptionBonus: 0,
      actionPoints: { value: 9, max: 9 }, wounds: { value: 8, max: 10, critical: 0 },
      characteristics: { wp: { total: 40, value: 40, bonus: 4 }, int: { total: 40, bonus: 4 } }
    },
    update: async d => d, updateEmbeddedDocuments: async () => []
  };
}

const opts = (mode = "normal", extra = {}) => ({ mPR: 4, prMod: 0, mode, path: "", modifier: 0, eldar: false,
  pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1, ...extra });
const card = () => captured.chat.map(m => String(m.content ?? "")).join("\n").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const phenMod = () => Number(captured.rolls.map(f => /^1d100 \+ (-?\d+)$/.exec(f)?.[1]).find(v => v != null));

/** Манифестация с заданными кубами: эPR с предмета, модификатор Феномена, текст карточки. */
async function cast(items, { mode = "normal", dice = null, power: p = power(), psyker, ...extra } = {}) {
  resetCaptured();
  captured.nextRoll = 1;
  captured.dice = dice;
  await executePsychotest(actor(items, psyker), p, opts(mode, extra));
  return { epr: p.updates.find(u => "system.sustainedEpr" in u)?.["system.sustainedEpr"], phen: phenMod(), text: card() };
}

/** Окно манифестации: эPR предпросмотра и текст. */
function dialog(items, pr = 4) {
  resetCaptured();
  showManifestDialog(actor(items), power());
  const vals = { "#psy-mode": "normal", "#psy-pr": String(pr), "#psy-variant": "-1", "#psy-path": "" };
  const nodes = {};
  const node = sel => (nodes[sel] ??= { value: vals[sel] ?? "0", textContent: "", style: {},
    classList: { toggle() {}, remove() {}, add() {} }, addEventListener() {}, checked: false, dataset: {} });
  captured.dialog.render({ querySelector: node, querySelectorAll: () => [], closest: () => null });
  return { epr: Number(nodes["#pm-epr"].textContent), text: captured.dialog.content.replace(/<[^>]+>/g, " ") };
}

beforeEach(() => { resetCaptured(); globalThis.game.user = { targets: new Set() }; globalThis.game.combat = undefined; });

describe("Пси-Усилитель: числа по Качеству", () => {
  it.each([
    ["poor", [], 0, 20, 10],
    ["common", [], 1, 15, 5],
    ["good", [], 1, 10, 0],
    ["best", [], 1, 0, 0],
    ["best", ["Чистый канал"], 2, 0, 0],
    ["best", ["Пси-фильтр", "Скрытый резонанс"], 1, 0, 0],
    ["best", ["Успокаивающий резонанс"], 1, -10, -10]
  ])("%s %j → эPR +%i, Феномены +%i, Прорывы +%i", (quality, chosen, epr, phen, peril) => {
    expect(psiAmplifier({ items: [amp(quality, { chosen })] })).toMatchObject({ epr, phen, peril });
  });

  it("не установлен, отключён или чужой имплант — ничего", () => {
    const none = { epr: 0, phen: 0, peril: 0 };
    expect(psiAmplifier({ items: [amp("common", { flags: {} })] })).toMatchObject(none);
    expect(psiAmplifier({ items: [amp("common", { flags: { installed: true, disabled: true } })] })).toMatchObject(none);
    expect(psiAmplifier({ items: [{ ...amp(), name: "Warp Eye / Варп-Глаз" }] })).toMatchObject(none);
    expect(psiAmplifier({ items: [] })).toMatchObject(none);
  });

  it("выбор Best.Q, сделанный раньше, на пониженном Качестве не действует", () => {
    const chosen = DOC.system.bestQualityEffects.map(e => e.label);
    expect(chosen).toEqual(["Чистый канал", "Пси-фильтр", "Успокаивающий резонанс", "Скрытый резонанс"]);
    expect(psiAmplifier({ items: [amp("good", { chosen })] })).toMatchObject({ epr: 1, phen: 10, peril: 0, filter: 0, hidden: false });
    expect(psiAmplifier({ items: [amp("best", { chosen })] })).toMatchObject({ epr: 2, phen: -10, peril: -10, filter: 20, hidden: true });
  });
});

describe("Пси-Усилитель в манифестации", () => {
  it("Common.Q: +1 эPR в окне и в броске, источник подписан", async () => {
    const base = await cast([]);
    const res = await cast([amp()]);
    expect(res.epr).toBe(base.epr + 1);
    expect(res.text).toContain("Пси-Усилитель (Comm.Q): +1 эPR");
    const win = dialog([amp()]);
    expect(win.epr).toBe(res.epr);
    expect(win.text).toContain("Пси-Усилитель (Comm.Q): +1 эPR, +15 к броску Феномена, +5 к броску Прорыва");
  });

  it("Poor.Q эPR не даёт, Best.Q с «Чистым каналом» — +2", async () => {
    expect((await cast([amp("poor")])).epr).toBe(4);
    expect(dialog([amp("poor")]).epr).toBe(4);
    expect((await cast([amp("best", { chosen: ["Чистый канал"] })])).epr).toBe(6);
    expect(dialog([amp("best", { chosen: ["Чистый канал"] })]).epr).toBe(6);
  });

  it("не установлен — окно и карточка прежние", async () => {
    const off = amp("common", { flags: {} });
    expect((await cast([off])).epr).toBe(4);
    expect(dialog([off]).text).not.toContain("Усилитель");
  });

  it.each([["poor", 20], ["common", 15], ["good", 10], ["best", 0]])("%s: +%i к броску Феномена", async (quality, plus) => {
    const base = await cast([], { mode: "push" });
    const res = await cast([amp(quality)], { mode: "push" });
    expect(res.phen).toBe(base.phen + plus);
    if (plus) expect(res.text).toContain(`: +${plus} к броску Феномена`);
  });

  it("Феномен не случился — строки о нём на карточке нет", async () => {
    const res = await cast([amp()]);
    expect(res.text).not.toContain("к броску Феномена");
  });

  it("Свинцовая Клеть гасит прибавку к Феноменам, эPR остаётся", async () => {
    const psyker = { focusItemId: "cage" };
    const base = await cast([leadCage], { mode: "push", path: "psychofocus", psyker });
    const res = await cast([leadCage, amp()], { mode: "push", path: "psychofocus", psyker });
    expect(res.phen).toBe(base.phen);
    expect(res.epr).toBe(base.epr + 1);
  });

  it("Прорыв: +5 к броску с подписью, Good.Q — без прибавки", async () => {
    // психотест, Феномен (уходит в Прорыв), Прорыв, Варп-Шок 1d5
    const dice = () => [1, 99, 50, 3];
    const res = await cast([amp()], { mode: "push", dice: dice() });
    expect(res.text).toContain("ВАРП-ПРОРЫВ! (бросок 55)");
    expect(res.text).toContain("Пси-Усилитель (Comm.Q): +5");
    const good = await cast([amp("good")], { mode: "push", dice: dice() });
    expect(good.text).toContain("ВАРП-ПРОРЫВ! (бросок 50)");
  });
});

describe("общий бросок Прорыва (rollPeril: манифестация, Усмирение Варпа, Мощь Переполняет)", () => {
  it("прибавка ложится на оба кубика Душесвязанного и Рубрики", async () => {
    captured.dice = [70, 12];
    const ahriman = { id: "r", type: "trait", name: "Rubric of Ahriman / Рубрика Аримана", system: {}, flags: {}, getFlag: () => undefined };
    const res = await rollPeril(actor([ahriman, amp("poor")]));
    expect(res.total).toBe(22);
    expect(res.note).toContain("два броска 80 и 22");
    expect(res.note).toContain("Пси-Усилитель (Poor.Q): +10");
  });

  it("без импланта бросок прежний — голый 1d100 без пометки", async () => {
    captured.dice = [70];
    const res = await rollPeril(actor());
    expect(res).toEqual({ total: 70, note: "" });
    expect(captured.rolls).toEqual(["1d100"]);
  });
});

describe("Best.Q: выборы, кроме «Чистого канала»", () => {
  const best = (...chosen) => amp("best", { chosen });

  it("«Успокаивающий резонанс»: −10 к Феномену и Прорыву, на карточке и в окне", async () => {
    const dice = () => [1, 99, 50, 3];   // психотест, Феномен (уходит в Прорыв), Прорыв, Варп-Шок
    const base = await cast([amp("best")], { mode: "push", dice: dice() });
    const res = await cast([best("Успокаивающий резонанс")], { mode: "push", dice: dice() });
    expect(res.phen).toBe(base.phen - 10);
    expect(res.text).toContain("Пси-Усилитель (Best.Q): −10 к броску Феномена");
    expect(res.text).toContain("ВАРП-ПРОРЫВ! (бросок 40)");
    expect(dialog([best("Успокаивающий резонанс")]).text).toContain("−10 к броску Феномена, −10 к броску Прорыва");
  });

  it("«Скрытый резонанс»: тест W−30 до психотеста, исход на карточке", async () => {
    // W 40 → порог 10. Первый кубик — следы, второй — психотест.
    const ok = await cast([best("Скрытый резонанс")], { dice: [10, 30] });
    expect(ok.text).toContain("Скрытый резонанс (W−30): порог 10, бросок 10 — Успех, следов манифестации не осталось");
    const fail = await cast([best("Скрытый резонанс")], { dice: [11, 30] });
    expect(fail.text).toContain("бросок 11 — Провал, следы манифестации остались");
    expect((await cast([amp("best")])).text).not.toContain("Скрытый резонанс");
  });

  it("«Пси-фильтр»: +20 к тесту Аннигиляции и к своему тесту Страха, чужим — нет", async () => {
    const fx = { kind: "test", char: "wp", mod: -30, perBpr: 5, label: "Аннигиляция", who: "self" };
    const threshold = async items => { resetCaptured(); captured.nextRoll = 50; await runPhenFx(fx, actor(items)); return Number(/порог (\d+)/.exec(card())[1]); };
    expect(await threshold([best("Пси-фильтр")])).toBe(await threshold([]) + 20);

    const fear = async (who, selected = []) => { resetCaptured(); captured.nextRoll = 50; await runPhenFx({ kind: "fear", rating: 2, ...who }, actor([best("Пси-фильтр")]), selected); return card(); };
    const plain = { ...actor([]), uuid: "Actor.other", id: "other" };
    const num = text => Number(/(?:порог|Порог|Цель)[^0-9]*(\d+)/.exec(text)?.[1]);
    expect(num(await fear({ self: true }))).toBe(num(await fear({}, [plain])) + 20);
  });

  it("«Пси-фильтр» подписан под строкой, где псайкер проходит тест, и только под ней", () => {
    const a = actor([best("Пси-фильтр")]);
    expect(phenCardFx(a, getPhenomenon(55))).toContain("Пси-фильтр");                    // Призраки Варпа: тест Страха
    expect(phenCardFx(a, getPeril(1), { peril: true })).toContain("Пси-фильтр");         // Бормотание: W+0
    expect(phenCardFx(a, getPhenomenon(73))).not.toContain("Пси-фильтр");                // Варп-Безумие: кроме псайкера
    expect(phenCardFx(a, getPhenomenon(10))).not.toContain("Пси-фильтр");                // «−5 на все тесты W» — это штраф
    expect(phenCardFx(actor([]), getPhenomenon(55))).not.toContain("Пси-фильтр");
  });
});

describe("Феномен и Прорыв при провале ритуала", () => {
  const R = failureKind => ({ name: "Тест", type: "summon", skillValue: "", testChar: "int", gmMod: 0, failureKind,   // порог 20: Int 40 − 20 (Навык не изучен)
    assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {}, numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5 });
  const ritual = async (kind, items, d100 = 40) => {
    resetCaptured();
    captured.dice = [21, d100, 100];
    await castRitual(R(kind), actor(items));
    return card();
  };

  it("прибавка импланта ложится на бросок и подписана", async () => {
    expect(await ritual("phenomenon", [])).toContain("Психический Феномен: 40 = 40");
    expect(await ritual("phenomenon", [amp()])).toContain("Психический Феномен: 40 +15 (Пси-Усилитель (Comm.Q)) = 55");
    expect(await ritual("peril", [amp()])).toContain("Варп-Прорыв: 40 +5 (Пси-Усилитель (Comm.Q)) = 45");
  });

  it("«Пси-фильтр» подписан под строкой с тестом", async () => {
    const filter = [amp("best", { chosen: ["Пси-фильтр"] })];
    expect(await ritual("phenomenon", filter, 55)).toContain("Пси-фильтр");        // Призраки Варпа: тест Страха
    expect(await ritual("phenomenon", filter, 40)).not.toContain("Пси-фильтр");    // Увядание: теста нет
  });
});
