// test/rules/plague-zombie.test.mjs — восстание Зомби и прочие хвосты болезней
// Основной книги (стр. 470–471, 29.11.2026): Чума Неверия, Штамм Фидаэ,
// Гниль Нургла (Чумонос), Вздох Смерти (психоволна), Ходячая Оспа (рана/убийство).
import { describe, it, expect } from "vitest";
import { zombieHalfChars, zombieNoSkills, zombieTalentSuppressed, halfUp, riseScheduleFor,
  ZOMBIE_HALF_CHARS, ZOMBIE_NO_SKILLS, ZOMBIE_WEAPON_TALENTS, ZOMBIE_NO_TALENTS } from "../../module/rules/plague-zombie.mjs";
import { CAPABILITIES } from "../../module/constants/capabilities.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const WARP = "packs-src/diseases/Варп_болезни";
const plague = packDocById("packs-src/traits", "PlagueZombieTr01");
const fidae = packDocById("packs-src/traits", "FidaeZombieTra01");
const actorWith = (...traits) => {
  const a = { items: [] };
  for (const t of traits) a.items.push({ ...t, parent: a });
  return a;
};
const talent = (a, name) => ({ type: "talent", name, parent: a });

describe("Черты Зомби", () => {
  it("возможности зарегистрированы", () => {
    for (const k of [ZOMBIE_HALF_CHARS, ZOMBIE_NO_SKILLS, ZOMBIE_WEAPON_TALENTS, ZOMBIE_NO_TALENTS]) expect(CAPABILITIES[k], k).toBeTruthy();
  });
  it("Чумной Зомби: Характеристики вдвое, без Навыков, Таланты — только оружейные", () => {
    const a = actorWith(plague);
    expect(zombieHalfChars(a)).toBe(true);
    expect(zombieNoSkills(a)).toBe(true);
    expect(zombieTalentSuppressed(talent(a, "Weapon Training / Оружейная Тренировка"))).toBe(false);
    expect(zombieTalentSuppressed(talent(a, "Iron Jaw / Стальная Челюсть"))).toBe(true);
  });
  it("Зомби Фидаэ теряет даже оружейные Таланты", () => {
    const a = actorWith(fidae);
    expect(zombieTalentSuppressed(talent(a, "Weapon Training / Оружейная Тренировка"))).toBe(true);
  });
  it("живой без Черт Зомби — ничего не гаснет", () => {
    const a = actorWith();
    expect(zombieHalfChars(a)).toBe(false);
    expect(zombieTalentSuppressed(talent(a, "Iron Jaw / Стальная Челюсть"))).toBe(false);
  });
  it("вдвое с округлением вверх", () => {
    expect([41, 40, 7, 0].map(halfUp)).toEqual([21, 20, 4, 0]);
  });
  it("обе Черты: Unnatural T (3), Stuff of Nightmares, без Бега", () => {
    for (const t of [plague, fidae]) {
      const es = t.flags["warhammer-dbc"].mechanics[0].entries;
      expect(es.find(e => e.kind === "trait" && e.sourceUuid.endsWith("jY9DymS8AVjRrTsp")).rating).toBe("3");
      expect(es.some(e => e.kind === "trait" && e.sourceUuid.endsWith("njhMytZB06EWtsQA"))).toBe(true);
      expect(es.some(e => e.capabilityKey === "movement.noRun")).toBe(true);
    }
  });
});

describe("Восстание по расписанию", () => {
  const rise = { traitId: "PlagueZombieTr01", delayMinutes: 7, doubleWounds: true };
  it("Чума Неверия: через 7 минут, Раны удвоены", () => {
    expect(riseScheduleFor(rise, 1000, "Чума Неверия")).toEqual({ at: 1000 + 420, traitId: "PlagueZombieTr01", doubleWounds: true, source: "Чума Неверия" });
  });
  it("убит Зомби — «с недостающими Ранами»: не удваиваются", () => {
    expect(riseScheduleFor(rise, 0, "x", { fromKill: true }).doubleWounds).toBe(false);
  });
  it("без Черты — не восстаёт", () => {
    expect(riseScheduleFor({ delayMinutes: 7 }, 0)).toBeNull();
  });
});

describe("Паки болезней", () => {
  it("Чума Неверия: восстание через 7 минут, убитые Чумным Зомби восстают", () => {
    const s = packDocById(WARP, "hLsBC3JxPLjmAZNq").system;
    expect(s.riseOnDeath).toEqual({ traitId: "PlagueZombieTr01", delayMinutes: 7, doubleWounds: true });
    expect(s.meleeSpread).toMatchObject({ trait: "Plague Zombie", killedRise: true });
  });
  it("Штамм Фидаэ: восстаёт сразу Зомби Фидаэ", () => {
    expect(packDocById(WARP, "t1pSkG8nhsf3O1XF").system.riseOnDeath).toEqual({ traitId: "FidaeZombieTra01", delayMinutes: 0, doubleWounds: true });
  });
  it("Гниль Нургла: из трупа Чумонос, при Inf 50+ — Герольд, до 7 суток", () => {
    expect(packDocById(WARP, "hfck3ePSodX4RmUD").system.onDeathSummon)
      .toEqual({ actorId: "xbOpfugnjpitK6yv", altActorId: "dLIvLAa1Rnuwv0Uu", altInfMin: 50, days: 7 });
    expect(packDocById("packs-src/bestiary/Демоны_Хаоса/Нургл", "xbOpfugnjpitK6yv").name).toMatch(/Plaguebearer/);
  });
  it("Вздох Смерти: волна 7 м, тест T+0", () => {
    expect(packDocById(WARP, "632Di7Jtzjrw7vwD").system.fatigueWave).toEqual({ radius: 7, char: "t", mod: 0 });
  });
  it("Ходячая Оспа: рана Оспоходца — тест T+0, убитый — заражён", () => {
    expect(packDocById(WARP, "jcp0sZgxO8OIyCdE").system.meleeSpread).toEqual({ trait: "Poxwalker", char: "t", mod: 0, killedInfect: true, killedRise: false });
  });
});
