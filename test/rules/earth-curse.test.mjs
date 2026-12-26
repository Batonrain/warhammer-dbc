// test/rules/earth-curse.test.mjs — Проклятье Земли (VI, М3В, Сергей 26.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { hasEarthCurse, earthCurseSuppressed, earthCurseMonthsOver, earthCurseStep, earthCurseDossier, awayText, earthCurseSkip, EARTH_CURSE_FLAG } from "../../module/rules/earth-curse.mjs";
import { SECONDS_PER_MONTH as M, SECONDS_PER_YEAR as Y } from "../../module/constants/imperial-calendar.mjs";
import { needsTimeSweep } from "../../module/rules/time-sweep-gate.mjs";

const wolf = (sys = {}, flags = {}) => ({ system: { race: "astartes", geneSeed: { legion: "VI" }, patronGod: "", ...sys },
  flags: { "warhammer-dbc": flags }, items: [] });

describe("Проклятье Земли", () => {
  it("только у Волков", () => {
    expect(hasEarthCurse(wolf())).toBe(true);
    expect(hasEarthCurse(wolf({ geneSeed: { legion: "VII" } }))).toBe(false);
  });
  it("подавляют Покровительство и Одержимость", () => {
    expect(earthCurseSuppressed(wolf())).toBe("");
    expect(earthCurseSuppressed(wolf({ patronGod: "khorne" }))).toBe("Покровительство");
    expect(earthCurseSuppressed(wolf({ alignment: "heretic", possessed: true }))).toBe("Одержимость");
  });
  it("месяцы сверх 20 лет — целые", () => {
    expect(earthCurseMonthsOver(0, 20 * Y)).toBe(0);
    expect(earthCurseMonthsOver(0, 20 * Y + M - 1)).toBe(0);
    expect(earthCurseMonthsOver(0, 20 * Y + 3 * M)).toBe(3);
  });
  it("такт: первый ставит базу, потом показывает только новые месяцы", () => {
    expect(earthCurseStep(null, { now: 5 })).toEqual({ state: { since: 5, notified: 0 }, pending: 0 });
    expect(earthCurseStep({ since: 0, notified: 0 }, { now: 19 * Y })).toBe(null);
    expect(earthCurseStep({ since: 0, notified: 0 }, { now: 20 * Y + 2 * M })).toEqual({ state: { since: 0, notified: 2 }, pending: 2 });
    expect(earthCurseStep({ since: 0, notified: 2 }, { now: 20 * Y + 2 * M })).toBe(null);
  });
  it("в саркофаге Дредноута отсчёт стоит", () => {
    // «Был дома» на карточке: отсчёт сдвигается только на ещё не прощённые месяцы.
    expect(earthCurseSkip({ since: 0, notified: 3 }, 3)).toEqual({ since: 3 * M, notified: 0 });
    expect(earthCurseSkip({ since: 50, notified: 0 }, 3)).toEqual({ since: 50, notified: 0 });   // уже «Побывал дома»
    expect(earthCurseSkip({ since: 0, notified: 1 }, 3)).toEqual({ since: M, notified: 0 });
    // Саркофаг/подавление: одна запись при входе (pausedAt) и одна при выходе (since сдвигается на паузу).
    const paused = earthCurseStep({ since: 0, notified: 0 }, { now: 25 * Y, dt: M, entombed: true });
    expect(paused).toEqual({ state: { since: 0, notified: 0, pausedAt: 25 * Y }, pending: 0 });
    expect(earthCurseStep(paused.state, { now: 26 * Y, dt: M, entombed: true })).toBe(null);
    expect(earthCurseStep(paused.state, { now: 26 * Y, dt: M })).toEqual({ state: { since: Y, notified: 0, pausedAt: null }, pending: 0 });
  });
  it("Досье и срок", () => {
    expect(awayText(20 * Y + M)).toBe("20 л 1 мес");
    const d = earthCurseDossier(wolf({}, { [EARTH_CURSE_FLAG]: { since: 0, notified: 0 } }), 20 * Y + M);
    expect(d).toMatchObject({ world: "Фенрис", away: "20 л 1 мес" });
    expect(d.note).toMatch(/\+1 Порчи/);
    expect(earthCurseDossier(wolf({ geneSeed: { legion: "I" } }), 0)).toBe(null);
  });
  it("обход по времени мира не пропускает Волка без метки", () => {
    expect(needsTimeSweep(wolf())).toBe(true);
  });
});
