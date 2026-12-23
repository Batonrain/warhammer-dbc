// test/sheets/psi-amplifier.test.mjs
//
// Psi-Amplifier / Пси-Усилитель (биоимплант Друкхари, warhammer-dbc-hwrg).
// Книга Аэльдари: Ответвления, pdf 189: «+1 эPR … +15 к варп–феноменам и +5 к
// варп–прорывам. Poor.Q: бонус к эPR отсутствует, бонусы до +20 и +10. Good.Q:
// к феноменам +10, к прорывам +5 нивелирует. Best.Q: дефект устранён»; выбор
// «Чистый канал»: бонус к эPR становится +2.
// Имплант — настоящий документ packs-src, числа окна сверены с карточкой.

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { packDocById } from "../support/pack-doc.mjs";
import { executePsychotest, showManifestDialog } from "../../module/sheets/tabs/psychic.mjs";
import { psiAmplifier } from "../../module/rules/psyker.mjs";
import { rollPeril } from "../../module/combat/rubric-sorcerer.mjs";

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
    ["best", ["Пси-фильтр", "Успокаивающий резонанс"], 1, 0, 0]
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

  it("«Чистый канал», выбранный раньше, на пониженном Качестве не действует", () => {
    expect(psiAmplifier({ items: [amp("good", { chosen: ["Чистый канал"] })] }).epr).toBe(1);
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
