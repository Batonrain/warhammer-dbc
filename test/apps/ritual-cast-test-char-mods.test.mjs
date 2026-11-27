// test/apps/ritual-cast-test-char-mods.test.mjs
//
// Модификаторы реестра правил к Порогу ритуала собираются по той
// Характеристике, через которую ритуал реально идёт (R.testChar — у
// большинства ритуалов Lore (I)), а не всегда по W (аудит книги, глава VI).

import "../support/foundry-stub.mjs";
import { resetCaptured, captured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect, vi } from "vitest";

const contexts = [];
vi.mock("../../module/rules/roll-mods.mjs", async importOriginal => {
  const orig = await importOriginal();
  return { ...orig, collectTestMods: (actor, ctx) => { contexts.push(ctx); return orig.collectTestMods(actor, ctx); } };
});
const { castRitual } = await import("../../module/apps/ritual-cast.mjs");

beforeEach(() => { resetCaptured(); contexts.length = 0; globalThis.game.user = {}; });

const actor = { id: "boss", uuid: "Actor.boss", name: "Каэль", type: "character", items: [],
  system: { characteristics: { int: { total: 40, bonus: 4 }, wp: { total: 30, bonus: 3 } }, skills: {}, groupSkills: {} } };
const R = testChar => ({
  name: "Тест", type: "summon", skillValue: "", testChar, gmMod: 50,
  assistants: 0, assistSacrificed: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
  numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5
});

describe("castRitual: модификаторы по Характеристике ритуала", () => {
  it("ритуал через I — модификаторы собираются по I", async () => {
    captured.dice = [1];
    await castRitual(R("int"), actor, {});
    expect(contexts.at(-1)).toMatchObject({ kind: "skill", char: "int" });
  });
  it("ритуал через W — по W", async () => {
    captured.dice = [1];
    await castRitual(R("wp"), actor, {});
    expect(contexts.at(-1)).toMatchObject({ kind: "skill", char: "wp" });
  });
});
