// test/rules/disease-escalation.test.mjs — нарастающая болезнь (Чума Разрушения, стр. 472).
import { describe, it, expect } from "vitest";
import { escalationDay, escalationPenalty, escalationBurstDue, escalationHelpless } from "../../module/rules/disease-escalation.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const DAY = 86400;
const plague = (extra = {}) => ({ infectedAt: 1000, escalation: { perDay: 20, helplessAboveT: true, burstDay: 7, astartesCycles: 7, cycle: 0, cycleAt: 0, ...extra } });
describe("Чума Разрушения", () => {
  it("день 1 — −20, день 3 — −60; до заражения — 0", () => {
    expect(escalationPenalty(plague(), 1000)).toBe(-20);
    expect(escalationPenalty(plague(), 1000 + 2 * DAY + 5)).toBe(-60);
    expect(escalationPenalty(plague(), 500)).toBe(-0);
  });
  it("штраф больше T — Беспомощен", () => {
    expect(escalationHelpless(plague(), 1000 + 2 * DAY, 50)).toBe(true);    // 60 > 50
    expect(escalationHelpless(plague(), 1000 + 1 * DAY, 50)).toBe(false);   // 40
  });
  it("развязка — через 7 суток от начала цикла", () => {
    expect(escalationBurstDue(plague(), 1000 + 7 * DAY - 1)).toBe(false);
    expect(escalationBurstDue(plague(), 1000 + 7 * DAY)).toBe(true);
    expect(escalationDay(plague({ cycleAt: 1000 + 7 * DAY }), 1000 + 7 * DAY + 10)).toBe(1);
  });
  it("пак Чумы Разрушения несёт нарастание", () => {
    const j = packDocById("packs-src/diseases/Варп_болезни", "OgzxD5NPwY6Lmkfi");
    expect(j.system.escalation).toMatchObject({ perDay: 20, helplessAboveT: true, burstDay: 7, astartesCycles: 7 });
  });
});

// Хворь Слабости: «потратил все ОД за Ход → 1d5 урона А», излечение — урон А восстановлен.
import { allApSpent, allApDamageHealed, allApDamageKeys } from "../../module/rules/disease-escalation.mjs";
describe("Хворь Слабости", () => {
  it("все ОД потрачены — да; остались ОД или Оглушён — нет", () => {
    expect(allApSpent({ system: { actionPoints: { value: 0, max: 2 }, conditions: {} } })).toBe(true);
    expect(allApSpent({ system: { actionPoints: { value: 1, max: 2 }, conditions: {} } })).toBe(false);
    expect(allApSpent({ system: { actionPoints: { value: 0, max: 2 }, conditions: { stunned: 1 } } })).toBe(false);
  });
  it("излечение — урон Ловкости сошёл в 0", () => {
    const sys = { allApDamage: { formula: "1d5", keys: "ag" } };
    expect(allApDamageKeys(sys)).toEqual(["ag"]);
    expect(allApDamageHealed({ charLoss: { ag: 0 } }, sys)).toBe(true);
    expect(allApDamageHealed({ charLoss: { ag: 3 } }, sys)).toBe(false);
  });
  it("пак: урон 1d5 в A и восстановление раз в 3 часа", () => {
    const j = packDocById("packs-src/diseases/Варп_болезни", "ZeFf4xoZltRNT08i");
    expect(j.system.allApDamage).toEqual({ formula: "1d5", keys: "ag" });
    const e = j.flags["warhammer-dbc"].mechanics[0].entries[0];
    expect(e).toMatchObject({ kind: "charRecovery", crTargets: ["ag"], crMode: "period", crHours: 3 });
    expect(e.id).toMatch(/^[A-Za-z0-9]{16}$/);
  });
});

// Тяжёлая болезнь: «за неделю вне постели +1 урон T» — тест по часам notInBed.
describe("Тяжёлая болезнь: неделя вне постели", () => {
  it("пак: раз в 168 ч 1 урона T, не лечится, только вне постели", () => {
    const j = packDocById("packs-src/diseases/Обычные_болезни", "9XCer8mditLr2Iw3");
    expect(j.system.periodicTests.find(t => t.notInBed)).toMatchObject({ everyHours: 168, char: "", formula: "1", keys: "t", locked: true });
  });
});

// Вздох Смерти: «Неделя непрерывного отдыха… затем тест Т+20» (стр. 470).
import { restCureStep } from "../../module/rules/disease-course.mjs";
describe("лечение отдыхом (Вздох Смерти)", () => {
  const D = 86400;
  const sys = { cureMode: "rest", cureRestDays: 7, restSince: 0 };
  it("начало отдыха записывает отсчёт", () => {
    expect(restCureStep(sys, "bedRest", { from: 100, to: 100 + D })).toEqual({ patch: { "system.restSince": 100 }, due: false });
  });
  it("неделя подряд — пора тест, отсчёт перезапущен", () => {
    expect(restCureStep({ ...sys, restSince: 100 }, "rest", { from: 100 + 6 * D, to: 100 + 7 * D }))
      .toEqual({ patch: { "system.restSince": 100 + 7 * D }, due: true });
  });
  it("активный режим сбрасывает отсчёт", () => {
    expect(restCureStep({ ...sys, restSince: 100 }, "active", { from: 0, to: 5 * D })).toEqual({ patch: { "system.restSince": 0 }, due: false });
  });
  it("другая болезнь не затронута", () => {
    expect(restCureStep({ cureMode: "bank" }, "rest", { from: 0, to: 30 * D })).toEqual({ patch: null, due: false });
  });
});

// Трескающиеся Кости (стр. 471): стадии по числу провалов утреннего теста T−20.
import { stageTickOn, diseaseStageBonuses } from "../../module/rules/disease-escalation.mjs";
describe("стадии по провалам (Трескающиеся Кости)", () => {
  const pain = { minCount: 3, maxCount: 4 };
  it("внутренняя боль — только на 3–4 провалах", () => {
    expect([0, 2, 3, 4, 5].map(c => stageTickOn(pain, c))).toEqual([false, false, true, true, false]);
    expect(stageTickOn({}, 0)).toBe(true);
  });
  const bones = c => ({ type: "disease", system: { active: true, failStage: { count: c, bonusFrom: 1, bonusTo: 2, bonusChar: "t", bonusValue: 2 } } });
  it("+2 T.b на 1–2 провалах, не раньше и не позже", () => {
    expect(diseaseStageBonuses([bones(0)])).toEqual({});
    expect(diseaseStageBonuses([bones(1)])).toEqual({ t: 2 });
    expect(diseaseStageBonuses([bones(2)])).toEqual({ t: 2 });
    expect(diseaseStageBonuses([bones(3)])).toEqual({});
  });
  it("неактивная болезнь бонуса не даёт", () => {
    const b = bones(1); b.system.active = false;
    expect(diseaseStageBonuses([b])).toEqual({});
  });
});

// Ревью пачки: тики по времени, пол T с надбавками, подписи стадий данными.
import { diseaseTickSchedule, flooredCharDamage, failStageText } from "../../module/rules/disease-course.mjs";
describe("течение болезни: порядок тиков, пол, стадии", () => {
  it("тики разных тестов идут по времени, а не тест за тестом", () => {
    const tests = [{ everyHours: 24 }, { everyHours: 7 }];
    const at = diseaseTickSchedule(tests, 0, { from: 0, to: 24 * 3600 }).map(e => [e.at / 3600, e.idx]);
    expect(at).toEqual([[7, 1], [14, 1], [21, 1], [24, 0]]);
  });
  it("при равном моменте — порядок тестов в списке", () => {
    const at = diseaseTickSchedule([{ everyHours: 7 }, { everyHours: 7 }], 0, { from: 0, to: 7 * 3600 }).map(e => e.idx);
    expect(at).toEqual([0, 1]);
  });
  it("пол T: урон срезается так, чтобы с надбавками T не ушла ниже 1", () => {
    expect(flooredCharDamage(5, 10, 1)).toBe(5);
    expect(flooredCharDamage(5, 3, 1)).toBe(2);
    expect(flooredCharDamage(1, 2, 1, 2)).toBe(0);   // Репликант с 2 мутациями: 1+2 пробило бы пол
    expect(flooredCharDamage(5, 3, 0, 2)).toBe(5);   // без пола — как есть
  });
  it("подпись стадии по числу провалов", () => {
    const stage = { stageTexts: [{ from: 1, to: 2, text: "A" }, { from: 3, to: 4, text: "B" }] };
    expect([0, 1, 2, 3, 5].map(c => failStageText(stage, c))).toEqual(["", "A", "A", "B", ""]);
  });
  it("тексты Трескающихся Костей и Чумы Разрушения — в паке, не в коде", () => {
    const bones = packDocById("packs-src/diseases/Варп_болезни", "sE6WQTWSblQPvPeC").system;
    expect(bones.failStage).toMatchObject({ deathAt: 7, bonusChar: "t", bonusValue: 2 });
    expect(bones.failStage.stageTexts).toHaveLength(3);
    expect(bones.periodicTests.map(t => [t.morning, t.countFail, t.minCount, t.maxCount, t.bleeding]))
      .toEqual([[true, true, 0, 0, false], [false, false, 3, 4, true]]);
    expect(packDocById("packs-src/diseases/Варп_болезни", "OgzxD5NPwY6Lmkfi").system.escalation.burstText).toMatch(/мух/);
  });
});

describe("расписание при длинном пропуске (ревью 2)", () => {
  it("частый тест не обрезается до первых 30 тиков, пока общий предел не исчерпан", () => {
    const D = 86400;
    const s = diseaseTickSchedule([{ morning: true }, { everyHours: 7 }], 1, { from: 1, to: 14 * D });
    const pain = s.filter(e => e.idx === 1);
    expect(pain.length).toBeGreaterThan(30);
    expect(s.length).toBeLessThanOrEqual(60);
    expect(s.some(e => e.idx === 0 && e.at > 10 * D)).toBe(true);
  });
});

// Трескающиеся Кости: переломы, +4 T.b против I, стадия 5–6 (стр. 471).
import { diseaseUnbreakable, diseaseImpactBonus, diseaseStageCaps } from "../../module/rules/disease-escalation.mjs";
describe("Трескающиеся Кости: остаток стадий", () => {
  const pack = packDocById("packs-src/diseases/Варп_болезни", "sE6WQTWSblQPvPeC").system;
  const at = count => [{ type: "disease", name: "Кости", system: { active: true, failStage: { ...pack.failStage, count } } }];
  it("1–2 провала: переломы не действуют, +2 Поглощения против I сверх +2 T.b", () => {
    expect([0, 1, 2, 3].map(c => diseaseUnbreakable(at(c)))).toEqual([false, true, true, false]);
    expect([0, 1, 2, 3].map(c => diseaseImpactBonus(at(c)))).toEqual([0, 2, 2, 0]);
  });
  it("5–6 провалов: S, T, A не выше 7, 1 ОД, 0 Реакций, тест боли W+10", () => {
    expect(diseaseStageCaps(at(4))).toEqual({ chars: {}, ap: null, reactions: null, pain: null });
    expect(diseaseStageCaps(at(5))).toEqual({ chars: { s: 7, t: 7, ag: 7 }, ap: 1, reactions: 0, pain: { char: "wp", mod: 10, source: "Кости" } });
    expect(diseaseStageCaps(at(6)).ap).toBe(1);
  });
  it("погашенная болезнь (Метка Нургла) ничего не даёт", () => {
    expect(diseaseUnbreakable(at(1), () => false)).toBe(false);
    expect(diseaseStageCaps(at(5), () => false).chars).toEqual({});
  });
});

import { BONE_BREAK_RE } from "../../module/rules/disease-escalation.mjs";
describe("Трескающиеся Кости: что считается переломом (ревью)", () => {
  it("ловит разные формулировки крит-таблиц, не трогает прочее", () => {
    for (const t of ["пока перелом не будет вылечен", "ломает одно из ребер", "рука ломается", "ломая пальцы", "рука сломана", "дробит ребра", "трещины в кости"])
      expect(BONE_BREAK_RE.test(t), t).toBe(true);
    expect(BONE_BREAK_RE.test("Цель Оглушена на 1 Раунд и получает Кровотечение")).toBe(false);
  });
});
