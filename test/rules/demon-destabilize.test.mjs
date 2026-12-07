// test/rules/demon-destabilize.test.mjs
//
// Дестабилизация формы демона (корбук, «Формы призыва», wdbc-1rno) — чистая
// арифметика перевода {бросок, Завеса} → секунды до изгнания в Варп.

import { describe, it, expect } from "vitest";
import { destabilizeRungSeconds, destabilizeDurationSeconds } from "../../module/rules/demon-destabilize.mjs";

describe("destabilizeRungSeconds — ступень по Завесе", () => {
  it("Завеса 0 или отрицательная — база, Раунды (5с)", () => {
    expect(destabilizeRungSeconds(0)).toBe(5);
    expect(destabilizeRungSeconds(-3)).toBe(5);
  });

  it("Завеса 1 — Минуты (60с)", () => {
    expect(destabilizeRungSeconds(1)).toBe(60);
  });

  it("Завеса 2 — Часы (3600с)", () => {
    expect(destabilizeRungSeconds(2)).toBe(3600);
  });

  it("Завеса 3 — Дни (86400с)", () => {
    expect(destabilizeRungSeconds(3)).toBe(86400);
  });

  it("Завеса 4 — Месяцы (30×86400с)", () => {
    expect(destabilizeRungSeconds(4)).toBe(30 * 86400);
  });

  it("Завеса 5 и выше — Неограниченно (null)", () => {
    expect(destabilizeRungSeconds(5)).toBeNull();
    expect(destabilizeRungSeconds(100)).toBeNull();
  });

  it("дробный total округляется вниз до целой ступени", () => {
    expect(destabilizeRungSeconds(1.9)).toBe(60); // не дотянул до ступени 2
  });
});

describe("destabilizeDurationSeconds — полный срок", () => {
  it("базовая ступень (Раунды): бросок × 5с", () => {
    expect(destabilizeDurationSeconds(5, 0)).toBe(25);
  });

  it("минимум применяется к БРОСКУ, не к секундам (книга: «мин. 2»)", () => {
    expect(destabilizeDurationSeconds(1, 0)).toBe(2 * 5); // бросок 1 < мин.2 → 2
    expect(destabilizeDurationSeconds(0, 0)).toBe(2 * 5);
  });

  it("минимум параметризуется (Хост книга даёт «мин. 1»)", () => {
    expect(destabilizeDurationSeconds(1, 0, { minRoll: 1 })).toBe(1 * 5);
  });

  it("ступень истончения умножает секунды на единицу той ступени", () => {
    expect(destabilizeDurationSeconds(3, 2)).toBe(3 * 3600); // Часы
  });

  it("Неограниченно (Завеса ≥5) — null, срока нет вовсе", () => {
    expect(destabilizeDurationSeconds(10, 5)).toBeNull();
  });
});

// Вселение в труп (core стр. 394, справка Аудита core-9 03.12): 1d5 Дней, та же лестница Завесы.
describe("destabilizeFormSpec — форма призыва", async () => {
  const { destabilizeFormSpec } = await import("../../module/rules/demon-destabilize.mjs");
  const { destabilizeValue } = await import("../../module/rules/delayed-summon.mjs");
  it("Истинная Форма — 1d10, Завеса как есть", () => {
    const f = destabilizeFormSpec(true);
    expect(f.die).toBe("1d10");
    expect(destabilizeRungSeconds(f.veilFor(0))).toBe(5);
  });
  it("Вселение — 1d5, старт с Дней: Завеса +1 — Месяцы, +2 — бессрочно, минус ниже Дней не опускает", () => {
    const f = destabilizeFormSpec("vessel");
    expect(f.die).toBe("1d5");
    expect(destabilizeDurationSeconds(9, f.veilFor(0))).toBe(9 * 86400);
    expect(destabilizeDurationSeconds(9, f.veilFor(-2))).toBe(9 * 86400);
    expect(destabilizeRungSeconds(f.veilFor(1))).toBeGreaterThan(86400);
    expect(destabilizeDurationSeconds(9, f.veilFor(2))).toBeNull();
  });
  it("проводка: окно ритуала и сокет-релей доносят \"vessel\" и \"cage\" Клети (ritual-cast.mjs, socket-handlers.mjs)", async () => {
    const fs = await import("node:fs");
    const read = p => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
    const rc = read("module/apps/ritual-cast.mjs");
    expect(rc).toContain(`const destabilize = trueFormSummon ? true : summonSection && R.summonForm === "vessel" ? "vessel" : false;`);
    expect(rc).toContain(`const trueFormSummon = summonSection && !["vessel", "host"].includes(R.summonForm);`);
    expect(rc.match(/startDestabilize: destabilize\b/g)).toHaveLength(2);
    expect(read("module/socket-handlers.mjs")).toContain(`startDestabilize: ["vessel", "cage"].includes(data.startDestabilize) ? data.startDestabilize : !!data.startDestabilize,`);
  });
  it("отложенный призыв хранит \"vessel\", а не true", () => {
    expect(destabilizeValue("vessel")).toBe("vessel");
    expect(destabilizeValue(1)).toBe(true);
    expect(destabilizeValue(undefined)).toBe(false);
  });
});
