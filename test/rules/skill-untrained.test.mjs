// test/rules/skill-untrained.test.mjs — Sahara task-8f82: гейт «нельзя неизученным» вне листа.
import { describe, it, expect, vi } from "vitest";
import { skillBlockedUntrained, warnSkillBlockedUntrained, untrainedSpecChoices, warpNavigationBlocked } from "../../module/rules/skill-untrained.mjs";

const actor = (skills) => ({ name: "Орда", system: { skills } });

describe("Навыки, недоступные неизученными, вне листа персонажа", () => {
  it("Psyniscience и Forbidden Lore без изучения — нельзя", () => {
    expect(skillBlockedUntrained(actor({ psyniscience: { rank: "untrained" } }), "psyniscience")).toBe(true);
    expect(skillBlockedUntrained(actor({}), "psyniscience")).toBe(true);
  });
  it("изученный — можно", () => {
    expect(skillBlockedUntrained(actor({ psyniscience: { rank: "known" } }), "psyniscience")).toBe(false);
  });
  it("обычный Навык неизученным — можно (−20 считает лист)", () => {
    expect(skillBlockedUntrained(actor({ dodge: { rank: "untrained" } }), "dodge")).toBe(false);
  });
  it("предупреждает и отменяет бросок", () => {
    const warn = vi.fn();
    globalThis.ui = { notifications: { warn } };
    expect(warnSkillBlockedUntrained(actor({}), "psyniscience")).toBe(true);
    expect(warn).toHaveBeenCalledOnce();
    delete globalThis.ui;
  });
});

// Просьба Сергея 25.12: специализацию группы, которую книга позволяет бросать неизученной
// (стр. 57: −20, кроме сноски ²), можно бросить и без записи на листе — выбором из списка.
describe("untrainedSpecChoices — что можно бросить неизученным", () => {
  const actor = (groupSkills = {}, bonus = {}) => ({ system: {
    characteristics: { int: { total: 40 }, ag: { total: 35 }, per: { total: 30 }, fel: { total: 25 } },
    groupSkills, groupSkillUntrainedBonus: bonus } });

  it("Вождение: только Наземное (Полёт и Корабль — сноска ²), на A −20", () => {
    const c = untrainedSpecChoices(actor(), "operate");
    expect(c.map(x => x.specKey)).toEqual(["surface"]);
    expect(c[0]).toMatchObject({ specialty: "Surface", char: "ag", total: 15 });
  });
  it("Запретные знания — вся группа под сноской ², списка нет", () => {
    expect(untrainedSpecChoices(actor(), "forbiddenLore")).toEqual([]);
  });
  it("Навигация: изученная специализация из списка уходит, остальные — на I −20", () => {
    const c = untrainedSpecChoices(actor({ navigation: [{ specKey: "surface", specialty: "Surface", rank: "trained" }] }), "navigation");
    expect(c.map(x => x.specKey)).toEqual(["stellar"]);
    expect(c.every(x => x.total === 20)).toBe(true);
  });
  it("Навигация (Варп) неизученной нельзя — домашнее правило Сергея 26.12 (5Б)", () => {
    expect(untrainedSpecChoices(actor(), "navigation").map(x => x.specKey)).toEqual(["surface", "stellar"]);
  });
  it("своя Характеристика специализации и смягчённый штраф группы (−10)", () => {
    const c = untrainedSpecChoices(actor({}, { trade: -10 }), "trade");
    expect(c.find(x => x.specKey === "cook")).toMatchObject({ char: "per", total: 20 });
    expect(c.find(x => x.specKey === "region")).toBeUndefined();
  });
  it("специализации с подстановкой (<Регион>) в список не идут", () => {
    expect(untrainedSpecChoices(actor(), "commonLore").some(x => x.specKey === "region")).toBe(false);
  });
});

describe("warpNavigationBlocked — Путешествие по Варпу без Навигации (Варп)", () => {
  const nav = (...entries) => ({ system: { groupSkills: { navigation: entries } } });
  it("навык не выбран или не Навигация — нельзя", () => {
    expect(warpNavigationBlocked(nav(), "")).toBe(true);
    expect(warpNavigationBlocked(nav(), "skill:psyniscience")).toBe(true);
  });
  it("Варп изучен — можно; неизучен или другая специализация — нельзя", () => {
    expect(warpNavigationBlocked(nav({ specKey: "warp", specialty: "Warp", rank: "trained" }), "group:navigation:0")).toBe(false);
    expect(warpNavigationBlocked(nav({ specialty: "Варп", rank: "known" }), "group:navigation:0")).toBe(false);
    expect(warpNavigationBlocked(nav({ specKey: "warp", specialty: "Warp", rank: "untrained" }), "group:navigation:0")).toBe(true);
    expect(warpNavigationBlocked(nav({ specKey: "surface", specialty: "Surface", rank: "trained" }), "group:navigation:0")).toBe(true);
  });
});
