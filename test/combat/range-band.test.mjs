// test/combat/range-band.test.mjs
//
// Полосы дальности (wdbc-mysg): диалог атаки уже меряет дистанцию до цели —
// галочку полосы он теперь ставит сам, по таблице стр. 40 корбука
// («+30 в упор 0,5–3 м · +10 до Rng/2 · +0 до Rng · −10 до Rng×2 ·
//  −30 до Rng×3»), дальше выстрел невозможен. Плюс «Положение выше» по
// elevation токенов.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { rangeBandKey, RANGE_BANDS, rangeBandBoundaries } from "../../module/rules/tactical-map.mjs";
import { hasHighGround } from "../../module/combat/tactical-map.mjs";

describe("rangeBandKey: метры + Rng → полоса", () => {
  it("до 3 м включительно — в упор, независимо от Rng", () => {
    expect(rangeBandKey(0, 30)).toBe("pointBlank");
    expect(rangeBandKey(3, 30)).toBe("pointBlank");
    expect(rangeBandKey(3, 4)).toBe("pointBlank");
  });

  it("от 3 м до половины Rng — короткая", () => {
    expect(rangeBandKey(4, 30)).toBe("short");
    expect(rangeBandKey(15, 30)).toBe("short");
  });

  it("от половины Rng до Rng — боевая", () => {
    expect(rangeBandKey(16, 30)).toBe("combat");
    expect(rangeBandKey(30, 30)).toBe("combat");
  });

  it("до двух Rng — дальняя, до трёх — экстремальная", () => {
    expect(rangeBandKey(31, 30)).toBe("long");
    expect(rangeBandKey(60, 30)).toBe("long");
    expect(rangeBandKey(61, 30)).toBe("extreme");
    expect(rangeBandKey(90, 30)).toBe("extreme");
  });

  it("дальше 3×Rng — цель вне дальности", () => {
    expect(rangeBandKey(91, 30)).toBe("out");
  });

  it("вырожденная короткая полоса (Rng 4): в упор сразу переходит в боевую", () => {
    expect(rangeBandKey(3, 4)).toBe("pointBlank");
    expect(rangeBandKey(4, 4)).toBe("combat");
  });

  it("без Rng или без дистанции считать нечего", () => {
    expect(rangeBandKey(10, 0)).toBe(null);
    expect(rangeBandKey(NaN, 30)).toBe(null);
    expect(rangeBandKey(undefined, 30)).toBe(null);
  });

  it("каждая полоса таблицы достижима и несёт модификатор книги", () => {
    const mods = Object.fromEntries(RANGE_BANDS.map(b => [b.key, b.mod]));
    expect(mods).toEqual({ pointBlank: 30, short: 10, combat: 0, long: -10, extreme: -30 });
    for (const b of RANGE_BANDS) expect(RANGE_BANDS.filter(x => x.key === b.key)).toHaveLength(1);
  });
});

describe("rangeBandBoundaries: границы полос в метрах (общая точка правды подсказки диалога и колец дальности wdbc-fb2d)", () => {
  it("Rng 30 — стандартные границы", () => {
    expect(rangeBandBoundaries(30)).toEqual({ pointBlank: 3, short: 15, combat: 30, long: 60, extreme: 90 });
  });

  it("нечётный Rng — граница короткой ровно Rng/2 (стр. 35), как у rangeBandKey (аудит 29)", () => {
    const b = rangeBandBoundaries(15);
    expect(b.short).toBe(7.5);
    expect(rangeBandKey(7, 15)).toBe("short");
    expect(rangeBandKey(8, 15)).toBe("combat");
  });

  it("подсказка и автоотметка согласны: каждая дистанция попадает в полосу по тем же границам", () => {
    const order = ["pointBlank", "short", "combat", "long", "extreme"];
    for (let rng = 1; rng <= 40; rng++) {
      const b = rangeBandBoundaries(rng);
      for (let d = 1; d <= rng * 3; d++) {
        // первая полоса, чей верхний край не меньше дистанции (вырожденные пропускаются тем же «≤»)
        const fromBounds = order.find(k => d <= b[k]);
        expect(rangeBandKey(d, rng), `Rng ${rng}, ${d} м`).toBe(fromBounds);
      }
    }
  });

  it("Rng 0 или отсутствующий — все границы схлопываются в 0, кроме упора", () => {
    expect(rangeBandBoundaries(0)).toEqual({ pointBlank: 3, short: 0, combat: 0, long: 0, extreme: 0 });
    expect(rangeBandBoundaries(undefined)).toEqual({ pointBlank: 3, short: 0, combat: 0, long: 0, extreme: 0 });
  });

  it("короткоствольное оружие (Rng ≤ 6): вырожденные короткая/боевая не уходят НАЗАД, границы монотонны", () => {
    // Rng 3: наивный расчёт (без clamp) дал бы short=2 < pointBlank=3 —
    // кольцо/подсказка «Короткая» рисовались бы ближе упора, т.е. задом
    // наперёд. С clamp короткая/боевая схлопываются в упор (3–3, 3–3).
    expect(rangeBandBoundaries(3)).toEqual({ pointBlank: 3, short: 3, combat: 3, long: 6, extreme: 9 });
    // Rng 4: короткая вырождена (2 < 3 → clamp до 3), боевая уже реальна (4 > 3).
    expect(rangeBandBoundaries(4)).toEqual({ pointBlank: 3, short: 3, combat: 4, long: 8, extreme: 12 });
  });
});

describe("hasHighGround: «Положение выше» по elevation", () => {
  const tok = elevation => ({ document: { elevation } });

  it("атакующий выше цели", () => {
    expect(hasHighGround(tok(3), tok(0))).toBe(true);
  });

  it("вровень или ниже — не выше", () => {
    expect(hasHighGround(tok(0), tok(0))).toBe(false);
    expect(hasHighGround(tok(0), tok(3))).toBe(false);
  });

  it("отсутствующая elevation считается нулём", () => {
    expect(hasHighGround(tok(undefined), tok(-2))).toBe(true);
  });

  it("принимает и голый TokenDocument", () => {
    expect(hasHighGround({ elevation: 5 }, { elevation: 1 })).toBe(true);
  });

  it("нет одного из токенов — null (отметят руками)", () => {
    expect(hasHighGround(null, tok(0))).toBe(null);
    expect(hasHighGround(tok(0), null)).toBe(null);
  });
});
