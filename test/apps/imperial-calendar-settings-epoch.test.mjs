// Возврат QA 25.12 (ЛК-14): Календарь ⚙ → «Эпоха» показывала сохранённую когда-то эпоху
// (815/351) при виджете 774.816.M41, и «Сохранить» без правок откатывало дату на 815.
import { describe, it, expect } from "vitest";
import { worldTimeToImperial, settingsEpoch, SECONDS_PER_YEAR, SECONDS_PER_FRACTION_UNIT, DEFAULT_CALENDAR_CONFIG }
  from "../../module/constants/imperial-calendar.mjs";

const cfg = { ...DEFAULT_CALENDAR_CONFIG, epochWorldTime: 0, epochMillennium: 41, epochYear: 815, epochFraction: 351 };
// Прошло больше года и ещё полдоли: сейчас 816 год.
const now = SECONDS_PER_YEAR + 423 * SECONDS_PER_FRACTION_UNIT + 1000;

describe("Настройки Календаря: «Сохранить» не двигает дату", () => {
  it("поля не тронуты — эпоха прежняя, дата та же", () => {
    const shown = worldTimeToImperial(now, cfg);
    expect(shown).toEqual({ millennium: 41, year: 816, fraction: 774 });
    const next = { ...cfg, ...settingsEpoch(cfg, now, { ...shown }, shown) };
    expect(worldTimeToImperial(now, next)).toEqual(shown);
    expect(next.epochWorldTime).toBe(0);
  });

  it("введена другая дата — сейчас она, смена доли года не сдвинулась", () => {
    const shown = worldTimeToImperial(now, cfg);
    const next = { ...cfg, ...settingsEpoch(cfg, now, { millennium: 41, year: 900, fraction: 10 }, shown) };
    expect(worldTimeToImperial(now, next)).toEqual({ millennium: 41, year: 900, fraction: 10 });
    const toNextFraction = SECONDS_PER_FRACTION_UNIT - 1000;
    expect(worldTimeToImperial(now + toNextFraction - 1, next).fraction).toBe(10);
    expect(worldTimeToImperial(now + toNextFraction, next).fraction).toBe(11);
  });

  it("окно открыто дольше смены доли — нетронутые поля всё равно не откатывают", () => {
    const shown = worldTimeToImperial(now, cfg);
    const later = now + SECONDS_PER_FRACTION_UNIT;
    const next = { ...cfg, ...settingsEpoch(cfg, later, { ...shown }, shown) };
    expect(worldTimeToImperial(later, next).fraction).toBe(775);
  });
});
