// test/rules/fetish.test.mjs
//
// core-9 п.2 (стр. 435): Фетиши — снимок умершего, Заряды, эффекты по шаблонам.

import { describe, it, expect } from "vitest";
import {
  FETISHES, snapshotFromActor, topChars, topSkills, heartOfPowerChanges, echoOfMasteryChanges,
  eyeOfGodsAmount, tallowThreshold, tallowHeal, fetishUseGate, riftShardPowers
} from "../../module/rules/fetish.mjs";

const ch = t => ({ total: t, bonus: Math.floor(t / 10) });
const corpse = {
  name: "Чемпион", uuid: "Actor.c",
  system: {
    characteristics: { ws: ch(55), bs: ch(30), s: ch(60), t: ch(50), ag: ch(35), int: ch(42), per: ch(30), wp: ch(45), fel: ch(20), inf: ch(37) },
    skills: { dodge: { rank: "expert" }, parry: { rank: "veteran" }, awareness: { rank: "trained" }, athletics: { rank: "knows" },
      command: { rank: "trained" }, intimidate: { rank: "veteran" }, stealth: { rank: "untrained" } },
    corruption: { value: 40 }, allegiance: "khorne"
  },
  items: [
    { type: "psychicPower", name: "Огонь", system: { discipline: "pyromancy" }, toObject() { return { _id: "x", name: this.name, type: this.type, system: this.system }; } },
    { type: "psychicPower", name: "Дар Тзинча", system: { discipline: "tzeentch" }, toObject() { return { _id: "y", name: this.name, type: this.type, system: this.system }; } },
    { type: "talent", name: "Что-то" }
  ]
};

describe("снимок умершего", () => {
  const src = snapshotFromActor(corpse);
  it("Характеристики, бонусы, Порча, покровитель, силы без _id", () => {
    expect(src).toMatchObject({ name: "Чемпион", uuid: "Actor.c", infBonus: 3, intBonus: 4, cor: 40, patron: "khorne" });
    expect(src.chars.s).toBe(60);
    expect(src.skills.stealth).toBeUndefined();
    expect(src.powers.map(p => p.name)).toEqual(["Огонь", "Дар Тзинча"]);
    expect(src.powers[0]._id).toBeUndefined();
  });
  it("три высшие Характеристики и пять лучших Навыков", () => {
    expect(topChars(src).map(([k]) => k)).toEqual(["s", "ws", "t"]);
    expect(topSkills(src).map(([, r]) => r)).toEqual(["expert", "veteran", "veteran", "trained", "trained"]);
  });
  it("Осколок Разлома не берёт силы Божественных дисциплин и Высшего Колдовства", () => {
    expect(riftShardPowers(src).map(p => p.name)).toEqual(["Огонь"]);
  });
});

describe("эффекты", () => {
  const src = snapshotFromActor(corpse);
  it("Сердце Силы: разница до Характеристики умершего в totalFx, только где своя ниже", () => {
    const own = { characteristics: { s: ch(40), ws: ch(60), t: ch(45) } };
    expect(heartOfPowerChanges(src, own)).toEqual([
      { key: "system.characteristics.s.totalFx", type: "add", value: 20, phase: "initial", priority: 0 },
      { key: "system.characteristics.t.totalFx", type: "add", value: 5, phase: "initial", priority: 0 }
    ]);
  });
  it("Эхо Мастерства: ранг Навыка поднимается до ранга умершего, не опускается", () => {
    const own = { skills: { dodge: { rank: "trained" }, parry: { rank: "expert" } } };
    const out = echoOfMasteryChanges(src, own);
    expect(out.find(c => c.key === "system.skills.dodge.rank")?.value).toBe("expert");
    expect(out.some(c => c.key === "system.skills.parry.rank")).toBe(false);
  });
  it("Око Богов: ½Inf.b окр.▲; Целебное Сало: Порог и лечение", () => {
    expect(eyeOfGodsAmount(src)).toBe(2);
    expect(tallowThreshold(30, src)).toBe(80);
    expect(tallowHeal(11)).toEqual({ wounds: 11, crits: 2 });
  });
});

describe("допуск к активации", () => {
  const item = (fx) => ({ flags: { "warhammer-dbc": { fetish: fx } } });
  it("без снимка — нужен снимок; без Зарядов — пуст; Осколок — только псайкеру", () => {
    expect(fetishUseGate(item({ key: "heartOfPower", charges: 5 }), {}).needsSource).toBe(true);
    expect(fetishUseGate(item({ key: "heartOfPower", charges: 0, source: {} }), {}).ok).toBe(false);
    expect(fetishUseGate(item({ key: "riftShard", charges: 1, source: {} }), { system: { psyker: { rating: 0 } } }).ok).toBe(false);
    expect(fetishUseGate(item({ key: "riftShard", charges: 1, source: {} }), { system: { psyker: { rating: 3 } } }).ok).toBe(true);
  });
  it("Заряды по книге", () => {
    expect(Object.fromEntries(Object.entries(FETISHES).map(([k, v]) => [k, v.charges]))).toEqual({
      ironLitany: 8, eyeOfGods: 3, signposts: 5, healingTallow: 4, anathemasBane: 3, heartOfPower: 5, blackTongue: 3, echoOfMastery: 6, riftShard: 1 });
  });
});

import { expectedPhase } from "../../module/constants/effect-keys.mjs";
describe("Эхо Мастерства: фаза эффекта совпадает с проверкой фаз (иначе починка фаз сломает эффект)", () => {
  it("ранг Навыка — initial, итог Навыка — final", () => {
    expect(expectedPhase("system.skills.dodge.rank")).toBe("initial");
    expect(expectedPhase("system.skills.dodge.total")).toBe("final");
    const out = echoOfMasteryChanges(snapshotFromActor(corpse), { skills: {} });
    expect(out.every(c => c.phase === expectedPhase(c.key))).toBe(true);
  });
});

// Разобрать QA 28.11 (прогон 22): Чёрный Язык со снимка персонажа. Персонаж
// хранит покровителя в patronGod (allegiance у него нет), и только Хаосит —
// у лоялиста оставшийся patronGod не делает его покровительствуемым.
describe("снимок умершего: покровитель персонажа", () => {
  const pc = (alignment, patronGod) => ({ name: "П", uuid: "Actor.p", system: { characteristics: {}, alignment, patronGod }, items: [] });
  it("Хаосит — patronGod; лоялист — без покровителя", () => {
    expect(snapshotFromActor(pc("heretic", "nurgle")).patron).toBe("nurgle");
    expect(snapshotFromActor(pc("loyal", "nurgle")).patron).toBe("");
  });
});
