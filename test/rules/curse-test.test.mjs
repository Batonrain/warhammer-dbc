// test/rules/curse-test.test.mjs — тест проклятья перед расстройством (М3В, Сергей 26.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { curseTestOf, fleshChangeOutcome, BATTLE_HAZE_TRAIT_ID } from "../../module/rules/curse-test.mjs";
import { readdirSync, readFileSync } from "node:fs";

const marine = (gs, sys = {}) => ({ system: { race: "astartes", geneSeed: { chapter: "", ...gs }, alignment: "loyalist", patronGod: "", ...sys }, items: [] });

describe("тест проклятья", () => {
  it("Тысяча Сынов и их ковены — Изменение Плоти W+20", () => {
    expect(curseTestOf(marine({ legion: "XV" }))).toMatchObject({ name: "Изменение Плоти", mod: 20, fail: "fleshChange", suppressed: "" });
    expect(curseTestOf(marine({ legion: "XV", chapter: "redecho" }))?.mod).toBe(20);
  });
  it("Колдун Рубрики подавляет", () => {
    expect(curseTestOf(marine({ legion: "XV" }, { eliteArchetype: "Rubric Sorcerer / Колдун Рубрики" })).suppressed).toBe("Колдун Рубрики");
  });
  it("Воины Богомолы — Боевая Дымка W+10; Белые Шрамы и прочие — нет", () => {
    expect(curseTestOf(marine({ legion: "V", chapter: "mantis" }))).toMatchObject({ name: "Боевая Дымка", mod: 10, fail: "battleHaze" });
    expect(curseTestOf(marine({ legion: "V" }))).toBe(null);
    expect(curseTestOf(marine({ legion: "V", chapter: "punishers" }))).toBe(null);
    expect(curseTestOf(marine({ legion: "XIII" }))).toBe(null);
    expect(curseTestOf({ system: { race: "human" } })).toBe(null);
  });
  it("провал Изменения Плоти: Лоялист — Отродье; Хаосит — мутация, у Нургла и без Бога — от Провала", () => {
    expect(fleshChangeOutcome(marine({ legion: "XV" }))).toEqual({ kind: "spawn" });
    expect(fleshChangeOutcome(marine({ legion: "XV" }, { alignment: "heretic", patronGod: "tzeentch" }))).toEqual({ kind: "mutation", failed: false });
    expect(fleshChangeOutcome(marine({ legion: "XV" }, { alignment: "heretic", patronGod: "nurgle" }))).toEqual({ kind: "mutation", failed: true });
    expect(fleshChangeOutcome(marine({ legion: "XV" }, { alignment: "heretic" }))).toEqual({ kind: "mutation", failed: true });
  });
  it("Черта Боевой Дымки в паке: Unnatural WS/BS/A +4 и +1 Реакция", () => {
    const f = readdirSync(new URL("../../packs-src/traits/", import.meta.url)).find(n => n.includes(BATTLE_HAZE_TRAIT_ID));
    const j = JSON.parse(readFileSync(new URL(`../../packs-src/traits/${f}`, import.meta.url), "utf8"));
    expect(j.system.effects.charBonuses).toEqual([{ stat: "ws", value: 4 }, { stat: "bs", value: 4 }, { stat: "ag", value: 4 }]);
    expect(j.effects[0].system.changes[0]).toMatchObject({ key: "system.reactions.max", value: 1 });
  });
});
