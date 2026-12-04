// test/apps/demonic-dominion.test.mjs
//
// core-8 п.1.4–1.6 (стр. 393): Демоническое Владычество — встречный тест W vs W
// с модификаторами призыва; победа ритуалиста — подчинение на W.b ритуалиста
// дней, победа демона — блок на W.b+Inf.b демона дней; Герольд и выше с Inf
// выше ритуалиста — автопровал; чужой подчинённый — Преимущество и +10×Успехи;
// массовое Владычество −5/−10/−25 за каждого после первого. Призыв в Истинной
// Форме запускает дестабилизацию; Презреннейшие/Воинство — по бюджету Успехов.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { dominionAutoFail, dominionBlockedUntil, foreignDominionBonus, massDominionPenalty,
         summonedCount, summonBudgetKind, blockKey, DAY_SECONDS, VILEST_RITUAL } from "../../module/rules/demonic-dominion.mjs";
import { rollDemonicDominion } from "../../module/apps/demonic-dominion.mjs";
import { castRitual, dominionModsFromRows } from "../../module/apps/ritual-cast.mjs";

beforeEach(() => { resetCaptured(); globalThis.game.user = {}; });

const NOW = 1000;
const ch = (t, b = Math.floor(t / 10)) => ({ total: t, bonus: b });
const ritualist = (over = {}) => ({ uuid: "Actor.rit", name: "Колдун", type: "character", items: [],
  system: { characteristics: { wp: ch(50), inf: ch(40), int: ch(40) }, skills: {}, groupSkills: {} }, ...over });
const demon = ({ name = "Кровопускатель", wp = 40, inf = 20, rank = "lesser", flags = {}, type = "daemon" } = {}) => ({
  uuid: `Actor.${name}`, name, type, system: { rank, characteristics: { wp: ch(wp), inf: ch(inf) } },
  getFlag: (_s, k) => flags[k], update: async () => {}
});
const recorder = () => { const calls = []; const fn = async (target, data) => calls.push({ target: target.name, data }); fn.calls = calls; return fn; };

describe("правила Владычества", () => {
  it("Герольд и выше с Inf выше ритуалиста — автопровал; низший или с меньшим Inf — нет", () => {
    expect(dominionAutoFail(ritualist(), demon({ rank: "herald", inf: 55 }))).toBe(true);
    expect(dominionAutoFail(ritualist(), demon({ rank: "herald", inf: 35 }))).toBe(false);
    expect(dominionAutoFail(ritualist(), demon({ rank: "lesser", inf: 90 }))).toBe(false);
  });
  it("блок после поражения действует до срока, по ключу ритуалиста без точек", () => {
    const d = demon({ flags: { dominionBlock: { [blockKey("Actor.rit")]: NOW + 50 } } });
    expect(blockKey("Actor.rit")).toBe("Actor_rit");
    expect(dominionBlockedUntil(ritualist(), d, NOW)).toBe(NOW + 50);
    expect(dominionBlockedUntil(ritualist(), d, NOW + 60)).toBe(0);
  });
  it("чужое действующее Владычество — Преимущество и +10×Успехи; своё — нет", () => {
    const flags = { dominionMaster: "Actor.other", dominionMasterName: "Соперник", dominionUntil: NOW + 10, dominionDeg: 3 };
    expect(foreignDominionBonus(ritualist(), demon({ flags }), NOW)).toEqual({ advantage: true, bonus: 30, masterName: "Соперник" });
    expect(foreignDominionBonus(ritualist({ uuid: "Actor.other" }), demon({ flags }), NOW)).toBeNull();
    expect(foreignDominionBonus(ritualist(), demon({ flags }), NOW + 20)).toBeNull();
  });
  it("массовое: −5 за низшего после первого, −10 за высшего зверя, −25 за колесницу", () => {
    expect(massDominionPenalty([demon()])).toBe(0);
    expect(massDominionPenalty([demon(), demon(), demon()])).toBe(10);
    expect(massDominionPenalty([demon({ rank: "greaterBeast" }), demon({ rank: "greaterBeast" })])).toBe(10);
    expect(massDominionPenalty([demon(), demon({ type: "vehicle", name: "Колесница" })])).toBe(5);
  });
  it("бюджет призыва", () => {
    expect(summonBudgetKind({ name: VILEST_RITUAL })).toBe("vilest");
    expect(summonBudgetKind({ name: "Ритуал" })).toBe("");
    expect(summonedCount("vilest", 3, demon())).toBe(3);
    expect(summonedCount("host", 5, demon())).toBe(5);
    expect(summonedCount("host", 5, demon({ rank: "greaterBeast" }))).toBe(2);
    expect(summonedCount("host", 9, demon({ type: "vehicle", name: "Колесница" }))).toBe(1);
    expect(summonedCount("", 7, demon())).toBe(1);
  });
});

describe("встречный тест (rollDemonicDominion)", () => {
  it("победа ритуалиста — подчинение на W.b ритуалиста дней (W.b 5)", async () => {
    captured.dice = [10, 90]; // ритуалист 10 vs W 50 — 5 Успехов; демон 90 vs 40 — провал
    const write = recorder();
    const res = await rollDemonicDominion(ritualist(), [demon()], { now: NOW, writeFn: write });
    expect(res.results[0].outcome).toBe("win");
    expect(write.calls[0].data).toMatchObject({
      "flags.warhammer-dbc.dominionMaster": "Actor.rit", "flags.warhammer-dbc.dominionUntil": NOW + 5 * DAY_SECONDS,
      "flags.warhammer-dbc.dominionDeg": 5 });
    expect(captured.chat.at(-1).content).toContain("подчинён");
  });
  it("победа демона — блок на W.b+Inf.b демона дней (4+2)", async () => {
    captured.dice = [95, 10];
    const write = recorder();
    await rollDemonicDominion(ritualist(), [demon()], { now: NOW, writeFn: write });
    expect(write.calls[0].data).toEqual({ "flags.warhammer-dbc.dominionBlock.Actor_rit": NOW + 6 * DAY_SECONDS });
  });
  it("модификаторы призыва идут в Порог: +20 к W 50 → 70", async () => {
    captured.dice = [65, 90];
    const res = await rollDemonicDominion(ritualist(), [demon()], { now: NOW, writeFn: recorder(), mods: [{ label: "Модификаторы призыва", val: 20 }] });
    expect(res.threshold).toBe(70);
    expect(res.results[0].outcome).toBe("win");
  });
  it("Герольд с большим Inf — без броска, автопровал; заблокированный — без броска", async () => {
    captured.dice = [];
    const blocked = demon({ name: "Блок", flags: { dominionBlock: { Actor_rit: NOW + 99 } } });
    const res = await rollDemonicDominion(ritualist(), [demon({ rank: "herald", inf: 60 }), blocked], { now: NOW, writeFn: recorder() });
    expect(res.results.map(r => r.outcome)).toEqual(["autofail", "blocked"]);
    expect(captured.rolls).toEqual([]);
  });
  it("чужой подчинённый бросает дважды и берёт лучший, с +10×Успехи", async () => {
    const flags = { dominionMaster: "Actor.other", dominionMasterName: "Соперник", dominionUntil: NOW + 10, dominionDeg: 2 };
    captured.dice = [30, 95, 55]; // ритуалист 30 vs 50; демон 95/55 vs 60 → берёт 55
    const res = await rollDemonicDominion(ritualist(), [demon({ flags })], { now: NOW, writeFn: recorder() });
    expect(res.results[0]).toMatchObject({ threshold: 60, rv: 55 });
  });
  it("Стяг Предводителя: +10 против низшего демона, против Герольда — нет (core-9)", async () => {
    const banner = { id: "bn", type: "runicWeave", name: "Стяг Предводителя", system: { installedOnType: "vehicle" },
      flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND",
        entries: [{ id: "e", kind: "capability", capabilityKey: "runicWeave.bannerOfTheLeader", when: {} }] }] } } };
    // массовое −5: Порог 45, бросок 20 → 2 Успеха; со Стягом 55 → 3. Оба демона 10 vs 40 → 3 Успеха.
    captured.dice = [20, 10, 10];
    const res = await rollDemonicDominion(ritualist({ items: [banner] }),
      [demon({ name: "Низший" }), demon({ name: "Герольд", rank: "herald", inf: 10 })], { now: NOW, writeFn: recorder() });
    expect(res.results.map(r => r.outcome)).toEqual(["win", "loss"]);
    expect(res.results[0].banner).toBe(10);
    expect(res.results[1].banner).toBe(0);
    expect(captured.chat.at(-1).content).toContain("Стяг Предводителя +10");
  });
  it("массовое: один бросок ритуалиста с −5, у каждого демона свой", async () => {
    captured.dice = [10, 90, 90];
    const res = await rollDemonicDominion(ritualist(), [demon({ name: "А" }), demon({ name: "Б" })], { now: NOW, writeFn: recorder() });
    expect(res.threshold).toBe(45);
    expect(res.results.map(r => r.outcome)).toEqual(["win", "win"]);
  });
});

describe("ритуал: Владычество без предмета и кнопка после Призыва", () => {
  const baseR = over => ({ name: "Тест", type: "summon", skillValue: "", testChar: "int", gmMod: 0,
    assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
    numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5, ...over });

  it("строки Порога → модификаторы Владычества без навыка, сложности и −Inf демона", () => {
    expect(dominionModsFromRows([
      { label: "Навык", val: 40, primary: true }, { label: "Сложность ритуала", val: -20 },
      { label: "Модификаторы призыва", val: 30 }, { label: "−Inf демона (Х)", val: -30 }, { label: "Псайкер (+2×PR)", val: 6 }
    ])).toEqual([{ label: "Модификаторы призыва", val: 30 }, { label: "Псайкер (+2×PR)", val: 6 }]);
  });

  it("тип «Владычество» без предмета и с отмеченным демоном — встречный W vs W, не тест навыка", async () => {
    captured.dice = [10, 90];
    const res = await castRitual(baseR({ type: "dominion" }), ritualist(), { dominionDemonsFn: () => [demon()] });
    expect(res.dominion[0].outcome).toBe("win");
    expect(captured.chat.at(-1).content).toContain("Сила Воли (W)");
  });

  it("успех Призыва: кнопка Владычества, дестабилизация у Истинной Формы, бюджет Презреннейших", async () => {
    captured.dice = [1];
    const calls = [];
    const spawnDemonFn = async (...a) => calls.push(a);
    const item = { id: "r1", name: VILEST_RITUAL, getFlag: () => undefined, system: { ritualType: "summon" } };
    // Призыв Презреннейших можно отложить (apps/delayed-summon.mjs) — здесь выпускаем сразу.
    await castRitual(baseR({ gmMod: 50, demonName: "Кровопускатель" }), ritualist(), { item, spawnDemonFn, delayChoiceFn: async () => false });
    expect(calls[0][2]).toMatchObject({ startDestabilize: true, budget: "vilest" });
    expect(captured.chat.at(-1).content).toContain("wh-dominion-btn");
  });
});

describe("правки по ревью", () => {
  it("свой Оруженосец — победа без броска и без записи блока", async () => {
    captured.dice = [];
    const write = recorder();
    const own = demon({ flags: { armigerBound: true } });
    own.system.masterUuid = "Actor.rit";
    const res = await rollDemonicDominion(ritualist(), [own], { now: NOW, writeFn: write });
    expect(res.results[0].outcome).toBe("own");
    expect(write.calls).toEqual([]);
  });
  it("успех ритуала «Призыв» без имени демона — кнопки Владычества нет; ритуал не из раздела «Призыв» — без дестабилизации", async () => {
    captured.dice = [1];
    const baseR = { name: "Т", type: "summon", skillValue: "", testChar: "int", gmMod: 50, assistants: 0, assistBonus: 10,
      summon: {}, curseFam: "close", curseSymp: {}, numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5 };
    await castRitual({ ...baseR }, ritualist());
    expect(captured.chat.at(-1).content).not.toContain("wh-dominion-btn");
    captured.dice = [1];
    const calls = [];
    await castRitual({ ...baseR, demonName: "Пёс" }, ritualist(),
      { item: { id: "r", name: "Ритуал Ищейки", getFlag: () => undefined, system: { ritualType: "observation" } },
        spawnDemonFn: async (...a) => calls.push(a) });
    expect(calls[0][2].startDestabilize).toBe(false);
  });
});

describe("демон в оружии: Подчинение и освобождение (п.3.6–3.7, 3.11)", async () => {
  const { rollWeaponDominion, rollWeaponRelease } = await import("../../module/apps/demonic-dominion.mjs");
  const { weaponDemonThreshold, weaponDominionResult, weaponReleaseThreshold } = await import("../../module/rules/demonic-dominion.mjs");
  const weapon = (dw = {}) => {
    const w = { name: "Клинок", flags: {}, system: { daemonWeapon: { bound: true, demonWb: 5, demonInf: 30, binding: 2, ...dw } },
      getFlag: (_s, k) => w.flags[k],
      update: async d => { for (const [k, v] of Object.entries(d)) {
        if (k === "system.daemonWeapon.subdued") w.system.daemonWeapon.subdued = v;
        if (k.startsWith("flags.warhammer-dbc.")) w.flags[k.slice(20)] = v; } } };
    return w;
  };

  it("порог демона: 10×W.b −5×Связывание; отпустить: W владельца −10×Связывание", () => {
    expect(weaponDemonThreshold({ demonWb: 5, binding: 2 })).toBe(40);
    expect(weaponReleaseThreshold(ritualist(), { binding: 2 })).toBe(30);
  });
  it("точная W демона (справка core-9, решение Сергея 03.12): W 47 вместо 10×W.b = 40; 0 — прежнее округление", async () => {
    const { weaponDemonW, weaponDemonWNote } = await import("../../module/rules/demonic-dominion.mjs");
    expect(weaponDemonThreshold({ demonWb: 4, demonW: 47, binding: 2 })).toBe(37);
    expect(weaponDemonW({ demonWb: 4, demonW: 0 })).toBe(40);
    expect(weaponDemonWNote({ demonWb: 4, demonW: 47 })).toBe("");
    expect(weaponDemonWNote({ demonWb: 4 })).toBe(" (10×W.b)");
  });
  it("Успехов больше 2×Inf.b демона — навсегда; иначе на W владельца дней", () => {
    expect(weaponDominionResult({ win: true, ownerDeg: 7, owner: ritualist(), dw: { demonInf: 30 }, now: NOW }))
      .toMatchObject({ subdued: true, permanent: true, until: 0 });
    expect(weaponDominionResult({ win: true, ownerDeg: 6, owner: ritualist(), dw: { demonInf: 30 }, now: NOW }))
      .toMatchObject({ subdued: true, permanent: false, until: NOW + 50 * DAY_SECONDS });
    expect(weaponDominionResult({ win: false, owner: ritualist(), dw: {}, now: NOW })).toMatchObject({ subdued: false });
  });
  it("бросок: победа владельца ставит Подчинён на оружии", async () => {
    captured.dice = [10, 90];
    const w = weapon();
    const res = await rollWeaponDominion(ritualist(), w, { now: NOW });
    expect(res.subdued).toBe(true);
    expect(w.system.daemonWeapon.subdued).toBe(true);
  });
  it("после поражения оружие Непокорно — повтор до срока не бросается", async () => {
    captured.dice = [95, 10];
    const w = weapon();
    await rollWeaponDominion(ritualist(), w, { now: NOW });
    captured.dice = [];
    expect(await rollWeaponDominion(ritualist(), w, { now: NOW + 10 })).toBeNull();
  });
  it("отпустить: тест W−10×Связывание, сопротивление демона — встречный", async () => {
    captured.dice = [25];
    expect(await rollWeaponRelease(ritualist(), weapon())).toBe(true);
    captured.dice = [35];
    expect(await rollWeaponRelease(ritualist(), weapon())).toBe(false);
    captured.dice = [25, 5]; // владелец 25 vs 30 — 1 Успех; демон 5 vs 40 — 4 Успеха
    expect(await rollWeaponRelease(ritualist(), weapon(), { demonResists: true })).toBe(false);
  });
});

// 8-core п.4 (стр. 394): подчинённый демон — в Командовании ритуалиста, пока срок не вышел.
import { dominionLapsedFor } from "../../module/rules/demonic-dominion.mjs";
describe("Подчинённый демон в Командовании", () => {
  it("победа — демон дописан в сброд ритуалиста (владелец листа)", async () => {
    captured.dice = [10, 90];
    let saved = null;
    const rit = ritualist({ isOwner: true, system: { ...ritualist().system, followers: [] }, update: async d => { saved = d; } });
    const res = await rollDemonicDominion(rit, [demon()], { now: NOW, writeFn: recorder() });
    expect(res.results[0].enlisted).toBe(true);
    expect(saved["system.followers"][0]).toMatchObject({ uuid: "Actor.Кровопускатель", type: "daemon" });
    expect(captured.chat.at(-1).content).toContain("Командование");
  });
  it("срок Владычества вышел — демон этого хозяина больше не подчинённый; чужой/свободный — не трогаем", () => {
    const flags = { dominionMaster: "Actor.rit", dominionUntil: NOW + 10 };
    expect(dominionLapsedFor(demon({ flags }), "Actor.rit", NOW)).toBe(false);
    expect(dominionLapsedFor(demon({ flags }), "Actor.rit", NOW + 20)).toBe(true);
    expect(dominionLapsedFor(demon({ flags }), "Actor.other", NOW + 20)).toBe(false);
    expect(dominionLapsedFor(demon(), "Actor.rit", NOW)).toBe(false);
  });
});
