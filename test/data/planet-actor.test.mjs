// Планета — отдельный актор (Книга Пустоты v4, V6-1).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { PlanetData } from "../../module/data/actor/planet.mjs";
import { CelestialBodyData } from "../../module/data/item/celestial-body.mjs";
import { planetActorData, mirroredChanges, ownershipDiffers } from "../../module/apps/planet-actor.mjs";

describe("актор Планеты", () => {
  it("поля тела celestialBody плюс ссылка на систему, без обратной ссылки на себя", () => {
    const planet = Object.keys(PlanetData.defineSchema());
    const body = Object.keys(CelestialBodyData.defineSchema()).filter(k => k !== "planetUuid");
    expect(planet).toEqual(expect.arrayContaining([...body, "systemUuid"]));
    expect(planet).not.toContain("planetUuid");
  });
  it("данные актора из тела: копия полей, ссылка на систему", () => {
    const body = { name: "Джокарис II", img: "x.svg", system: { bodyType: "planet", habitability: "verdant", planetUuid: "Actor.old", resources: { ore: 40 } } };
    const d = planetActorData(body, "Actor.sys");
    expect(d).toMatchObject({ name: "Джокарис II", type: "planet", system: { bodyType: "planet", habitability: "verdant", systemUuid: "Actor.sys", resources: { ore: 40 } } });
    expect(d.system.planetUuid).toBeUndefined();
    expect(body.system.planetUuid).toBe("Actor.old");
  });
  it("зеркало актор ↔ отметка: имя и поля system, без ссылок друг на друга", () => {
    expect(mirroredChanges({ name: "Новое", system: { population: { size: "руины" }, systemUuid: "Actor.x" } }))
      .toEqual({ name: "Новое", "system.population.size": "руины" });
    expect(mirroredChanges({ system: { planetUuid: "" } })).toBeNull();
    expect(mirroredChanges({ _id: "abc" })).toBeNull();
  });
  it("права Планеты — как у системы; смена прав системы снимает лишних (QA 19:12)", () => {
    const own = { default: 0, gm1: 3, fish: 2 };
    expect(planetActorData({ name: "П", system: {} }, "Actor.s", own).ownership).toEqual(own);
    expect(planetActorData({ name: "П", system: {} }, "Actor.s").ownership).toBeUndefined();
    expect(ownershipDiffers({ default: 0, gm1: 3 }, own)).toBe(true);
    expect(ownershipDiffers({ default: 0, gm1: 3, fish: 2 }, { default: 0, gm1: 3 })).toBe(true);   // снятие пользователя
    expect(ownershipDiffers(own, { ...own })).toBe(false);
  });
});
