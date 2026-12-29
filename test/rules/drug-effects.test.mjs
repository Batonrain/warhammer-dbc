// Сверка Основной книги, пачка 4 «Химия»: сроки в единицах книги, «+X на тесты»,
// урон пост-эффекта в несколько Характеристик (module/rules/drug-effects.mjs).
import { describe, it, expect } from "vitest";
import { drugExpiryAt, roundsCounterFor, drugRoundTicks, charDamageStats,
         drugTestModRules, testModsLabel, drugDurationLabel } from "../../module/rules/drug-effects.mjs";
import { parsePenaltyMods } from "../../module/rules/drug-withdrawal.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

const drug = (system, name = "Препарат") => ({ id: name, name, type: "drug", system });

describe("срок в единицах книги", () => {
  it("минуты, часы, сутки, Раунды по 5 секунд", () => {
    expect(drugExpiryAt(10, "minutes", 100)).toBe(700);
    expect(drugExpiryAt(2, "hours", 0)).toBe(7200);
    expect(drugExpiryAt(1, "days", 0)).toBe(86400);
    expect(drugExpiryAt(3, "rounds", 0)).toBe(15);
  });
  it("без единицы или без срока — вручную", () => {
    expect(drugExpiryAt(10, "", 0)).toBeNull();
    expect(drugExpiryAt(0, "hours", 0)).toBeNull();
  });
  it("счётчик боя — только у Раундов", () => {
    expect(roundsCounterFor(7, "rounds")).toBe(7);
    expect(roundsCounterFor(60, "minutes")).toBe(0);
  });
  it("подпись", () => {
    expect(drugDurationLabel(2, "hours")).toBe("2 часа");
    expect(drugDurationLabel(11, "rounds")).toBe("11 Раундов");
  });
});

describe("смена боевого Раунда", () => {
  it("тикают только действующие препараты со сроком в Раундах", () => {
    const stimm = drug({ durationUnit: "rounds", activeEffect: { isActive: true, roundsRemaining: 2 } }, "Стимм");
    const last = drug({ durationUnit: "rounds", activeEffect: { isActive: true, roundsRemaining: 1 } }, "Шквал");
    const hours = drug({ durationUnit: "hours", activeEffect: { isActive: true, roundsRemaining: 5 } }, "Роза");
    const after = drug({ durationUnit: "minutes", afterEffectDurationUnit: "rounds",
      activeEffect: { isActive: true, isAfterEffect: true, roundsRemaining: 3 } }, "Тиресий");
    const off = drug({ durationUnit: "rounds", activeEffect: { isActive: false, roundsRemaining: 4 } }, "Снят");
    const ticks = drugRoundTicks([stimm, last, hours, after, off]);
    expect(ticks.map(t => [t.item.name, t.left, t.expired])).toEqual([
      ["Стимм", 1, false], ["Шквал", 0, true], ["Тиресий", 2, false]
    ]);
  });
});

describe("урон пост-эффекта", () => {
  it("список Характеристик через запятую", () => {
    expect(charDamageStats("s,t")).toEqual(["s", "t"]);
    expect(charDamageStats(" per ")).toEqual(["per"]);
    expect(charDamageStats("")).toEqual([]);
  });
});

describe("«+X на тесты» — правило, а не правка Характеристики", () => {
  it("основной эффект и пост-эффект — свои поля", () => {
    const ripper = drug({ testMods: "basedon:ag=30; basedon:per=30", activeEffect: { isActive: true } }, "Потрошитель");
    const mortis = drug({ testMods: "basedon:wp=5", afterEffectTestMods: "basedon:wp=-20",
      activeEffect: { isActive: true, isAfterEffect: true } }, "Мортис");
    const idle = drug({ testMods: "all=10", activeEffect: { isActive: false } });
    const rules = drugTestModRules([ripper, mortis, idle]);
    expect(rules).toHaveLength(2);
    expect(rules[0].effects).toEqual([
      expect.objectContaining({ kind: "rollBonus", target: "basedon:ag", value: 30, auto: true }),
      expect.objectContaining({ target: "basedon:per", value: 30 })
    ]);
    expect(rules[1].effects).toEqual([expect.objectContaining({ target: "basedon:wp", value: -20 })]);
  });
  it("подпись для карточки", () => {
    expect(testModsLabel("basedon:ag=30; initiative=10")).toBe("тесты A +30, Инициатива +10");
  });
});

describe("пак Химии по книге", () => {
  const docs = () => packDocuments("chemistry", "drug").map(({ doc }) => doc);
  const byEn = en => docs().find(d => d.name.startsWith(`${en} /`));

  it("все записи testMods/afterEffectTestMods разбираются без мусора", () => {
    for (const d of docs()) {
      for (const f of ["testMods", "afterEffectTestMods"]) {
        expect(parsePenaltyMods(d.system[f]).errors, `${d.name}: ${f}`).toEqual([]);
      }
    }
  });

  it("единицы срока — только известные", () => {
    const ok = new Set(["", "rounds", "minutes", "hours", "days"]);
    for (const d of docs()) {
      expect(ok.has(d.system.durationUnit ?? ""), d.name).toBe(true);
      expect(ok.has(d.system.afterEffectDurationUnit ?? ""), d.name).toBe(true);
    }
  });

  it("Потрошитель: +30 на тесты A и P, а не к Характеристикам; пост-эффект — Toxic, не урон в P", () => {
    const d = byEn("Ripper");
    expect(d.system.statMods.ag).toBe(0);
    expect(d.system.statMods.per).toBe(0);
    expect(d.system.testMods).toContain("basedon:ag=30");
    expect(d.system.afterEffectCharDamage.stat).toBe("");
  });

  it("Тиск и Сатрофин: «+30 к A и P» — правка Характеристики остаётся", () => {
    expect(byEn("Slaught").system.statMods.ag).toBe(30);
    expect(byEn("Satrophine").system.statMods.s).toBe(30);
  });

  it("Шквал: T.b Раундов, урон в S и T; Стимм: 3d10 Раундов, пост-эффект час −20 к тестам S, T, A", () => {
    const b = byEn("Barrage");
    expect(b.system.durationUnit).toBe("rounds");
    expect(b.system.afterEffectCharDamage.stat).toBe("s,t");
    const s = byEn("Stimm");
    expect(s.system.durationUnit).toBe("rounds");
    expect(s.system.afterEffectStatMods.s).toBe(0);
    expect(s.system.afterEffectTestMods).toContain("basedon:s=-20");
    expect([s.system.afterEffectDuration, s.system.afterEffectDurationUnit]).toEqual(["1", "hours"]);
  });

  it("Мортис: пост-эффект час −20 к тестам W", () => {
    const m = byEn("Mortis");
    expect(m.system.afterEffectStatMods.wp).toBe(0);
    expect(m.system.afterEffectTestMods).toBe("basedon:wp=-20");
  });
});

// Шквал (core стр. 282): «2×T.b аблативных Ран» — пул наполняется в момент приёма, не только максимум.
import { drugAblativeGrant } from "../../module/rules/drug-effects.mjs";
describe("аблатив препарата при приёме", () => {
  const item = value => ({ flags: { "warhammer-dbc": { mechanics: [{ operator: "AND", entries: [
    { kind: "poolMax", poolTarget: "ablativeWounds", value }, { kind: "poolMax", poolTarget: "fate", value: "1" }] }] } } });
  it("формула из записей poolMax «Аблативные Раны» по Характеристикам принявшего", () => {
    expect(drugAblativeGrant(item("2*t"), { t: 4 })).toBe(8);
    expect(drugAblativeGrant({ flags: {} }, { t: 4 })).toBe(0);
  });
  it("Шквал в паке — наркотик, 2×T.b аблатива", () => {
    const d = packDocuments("chemistry", "drug").map(({ doc }) => doc).find(x => x.name === "Barrage / Шквал");
    expect(d.system.drugCategory).toBe("narcotic");
    expect(drugAblativeGrant(d, { t: 5 })).toBe(10);
    const traits = d.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).filter(e => e.kind === "trait");
    expect(traits.map(e => [e.sourceName.split(" / ")[0], e.rating])).toEqual([["Unnatural Strength", 5], ["Unnatural Toughness", 5]]);
  });
});
