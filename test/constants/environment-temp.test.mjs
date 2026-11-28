// test/constants/environment-temp.test.mjs
//
// Температура сцены (корбук «Опасности», стр. 483). Жара — таблица книги
// (30…65°C, тест T и частота). Холод книга цифрами не даёт: «модификаторы
// по усмотрению ГМа», период «по решению ГМа» — придуманная прежде таблица
// холода снята (решение Сергея 27.11.2026, «всё по книге»).

import { describe, it, expect } from "vitest";
import { tempEffect, envView, normalizeEnv } from "../../module/constants/environment.mjs";

describe("tempEffect — жара по таблице книги", () => {
  it.each([
    [30, 15, "раз в 8 часов"], [35, 10, "раз в 4 часа"], [40, 5, "раз в 2 часа"],
    [45, 0, "каждый час"], [50, -5, "раз в 30 минут"], [55, -10, "раз в 5 минут"],
    [60, -15, "каждую минуту"], [65, -20, "каждый Ход"]
  ])("%i°C → T%i, %s", (t, test, freq) => {
    expect(tempEffect(t)).toMatchObject({ kind: "hot", test, freq, active: true });
  });
});

describe("tempEffect — холод без своей таблицы", () => {
  it.each([10, 0, -10, -40])("%i°C — ни модификатора, ни частоты, тест не автоматический", t => {
    const e = tempEffect(t);
    expect(e.active).toBe(false);
    expect(e.test).toBeNull();
    expect(e.freq).toBe("");
  });
  it("мороз подписан как холод на усмотрение ГМа", () => {
    expect(tempEffect(-20)).toMatchObject({ kind: "cold" });
    expect(tempEffect(-20).label).toMatch(/ГМ/);
  });
  it("envView: у холода нет «T±N» на виджете", () => {
    expect(envView(normalizeEnv({ temp: -40 })).temp.testSigned).toBe("");
  });
});
