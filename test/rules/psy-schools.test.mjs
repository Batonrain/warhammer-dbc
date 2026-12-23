// test/rules/psy-schools.test.mjs
// «Мистика»: силы по школам, внутри по алфавиту, поиск по обоим названиям.

import { describe, it, expect } from "vitest";
import { psySchools, matchesPower } from "../../module/rules/psy-schools.mjs";

const p = (name, disciplineLabel, extra = {}) => ({ name, disciplineLabel, ...extra });

describe("psySchools", () => {
  it("школы и силы стоят по русскому алфавиту, силы без Дисциплины последними", () => {
    const out = psySchools([
      p("Warptime / Варп-время", "Колдовство"),
      p("Endurance / Выносливость", "Биомантия"),
      p("Homebrew / Самодельная", ""),
      p("Iron Arm / Железная рука", "Биомантия"),
      p("Life Leech / Вытягивание жизни", "Биомантия")
    ]);
    expect(out.map(s => s.label)).toEqual(["Биомантия", "Колдовство", "Без Дисциплины"]);
    expect(out[0].powers.map(x => x.name.split(" / ")[1]))
      .toEqual(["Выносливость", "Вытягивание жизни", "Железная рука"]);
  });

  it("заголовок считает поддерживаемые и помечает Фокус", () => {
    const [bio] = psySchools([
      p("A / А", "Биомантия", { isSustained: true, hasFocus: true }),
      p("B / Б", "Биомантия", { hasFocus: true })
    ]);
    expect(bio).toMatchObject({ sustained: 1, focus: true });
    expect(bio.powers).toHaveLength(2);
  });
});

describe("matchesPower", () => {
  it("находит по русскому и английскому названию без учёта регистра и «ё»", () => {
    expect(matchesPower("Iron Arm / Железная рука", "РУК")).toBe(true);
    expect(matchesPower("Iron Arm / Железная рука", "arm")).toBe(true);
    expect(matchesPower("Black Star / Чёрная звезда", "черная")).toBe(true);
    expect(matchesPower("Iron Arm / Железная рука", "огонь")).toBe(false);
    expect(matchesPower("Iron Arm / Железная рука", "  ")).toBe(true);
  });
});
