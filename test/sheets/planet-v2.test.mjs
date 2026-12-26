// test/sheets/planet-v2.test.mjs
// Лист Планеты (отдельный актор, Книга Пустоты v4): договор шаблона с классом и
// что игрок видит до разведки.

import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { describeV2Sheet } from "../support/v2-sheet-contract.mjs";
import { WarhammerPlanetSheet } from "../../module/sheets/planet-sheet.mjs";

describeV2Sheet(WarhammerPlanetSheet, {
  sheet: "module/sheets/planet-sheet.mjs",
  template: "templates/actor/planet-sheet.hbs"
});

const planet = system => ({
  name: "Ферос", uuid: "Actor.p1", isOwner: true, items: [],
  system: { bodyType: "planet", resources: {}, population: {}, defense: {}, improvements: [], ...system }
});
const ctxOf = (actor, isGM) => {
  const prev = globalThis.game.user;
  globalThis.game.user = { ...(prev || {}), isGM };
  const sheet = Object.assign(Object.create(WarhammerPlanetSheet.prototype),
    { actor, isEditable: true, tabGroups: { primary: "overview" } });
  return sheet._prepareContext({}).finally(() => { globalThis.game.user = prev; });
};

describe("лист Планеты", () => {
  it("сводка мира и ресурсы с уровнем Изобилия", async () => {
    const ctx = await ctxOf(planet({ scouted: true, bodySize: "large", climate: "cold", zone: "outerReaches",
      resources: { ore: 50 }, population: { size: "Миллионы" } }), false);
    expect(ctx.worldChips.map(c => c.label)).toEqual(["Большой", "Холодный"]);
    expect(ctx.planetSub).toContain("Внешние Пределы");
    expect(ctx.richResources).toBe(1);
    expect(ctx.cbResources.find(r => r.key === "ore").level).toBe("Обширное");
    expect(ctx.cbHasColony).toBe(true);
  });

  it("игрок до разведки не видит данных, МИ видит", async () => {
    const p = planet({ scouted: false });
    expect((await ctxOf(p, false)).cbScouted).toBe(false);
    expect((await ctxOf(p, true)).cbScouted).toBe(true);
  });
});
