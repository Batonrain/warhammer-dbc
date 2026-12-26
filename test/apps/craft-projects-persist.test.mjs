// Находка Аудита 25.12: проекты Мастерской и вкладки «Крафт» жили до перезагрузки страницы.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { loadCraftProjects, saveCraftProjects, CRAFT_PROJECTS_FLAG } from "../../module/apps/craft-workshop.mjs";

const store = (flags = {}, isOwner = true) => {
  const writes = [];
  return { isOwner, writes, getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; writes.push(v); } };
};

describe("проекты Крафта сохраняются", () => {
  it("пишется только изменение, читается сохранённое", async () => {
    const s = store();
    const model = { _craftStore: s, projects: [{ id: "p1", project: { accumulated: 7 } }] };
    saveCraftProjects(model); saveCraftProjects(model);
    expect(s.writes.length).toBe(1);
    model.projects[0].project.accumulated = 9;
    saveCraftProjects(model);
    expect(s.writes.length).toBe(2);
    expect(loadCraftProjects(s)[0].project.accumulated).toBe(9);
    expect(CRAFT_PROJECTS_FLAG).toBe("craftProjects");
  });
  it("без прав на актора и без сохранённого — ничего", () => {
    const s = store({}, false);
    saveCraftProjects({ _craftStore: s, projects: [{ id: "p" }] });
    expect(s.writes.length).toBe(0);
    expect(loadCraftProjects(s)).toBe(null);
  });
});

describe("готовый предмет Крафта ложится на лист (находка Аудита 25.12)", () => {
  it("найден по названию — создан с Качеством проекта; не найден — строка «положите вручную»", async () => {
    const { CraftWorkshop } = await import("../../module/apps/craft-workshop.mjs");
    const doc = { name: "Lasgun / Лазган", type: "weapon", toObject: () => ({ name: "Lasgun / Лазган", type: "weapon", system: { quality: "common" } }) };
    const pack = { folders: { contents: [] }, getIndex: async () => [{ _id: "lg", name: "Lasgun / Лазган" }], getDocument: async () => doc };
    globalThis.game.packs = { get: k => (k === "warhammer-dbc.weapons" ? pack : null) };
    const created = [];
    const crafter = { name: "Технопровидец", isOwner: true, createEmbeddedDocuments: async (_t, data) => { created.push(...data); return data; } };
    const model = Object.create(CraftWorkshop.prototype);
    const proj = { title: "Лазган", quality: "good", project: {} };
    expect(await model._grantCraftedItem(proj, crafter)).toContain("положен на лист");
    expect(created[0].system.quality).toBe("good");
    expect(proj.project.itemCreated).toBe(true);
    expect(await model._grantCraftedItem({ title: "Нечто", quality: "common", project: {} }, crafter)).toContain("вручную");
  });
});

describe("биоимплант с полным именем «En / Ru» находится", () => {
  it("по половине имени", async () => {
    const { CraftWorkshop } = await import("../../module/apps/craft-workshop.mjs");
    const doc = { name: "Bloodfire Gland / Железа", type: "implant", toObject: () => ({ name: "x", type: "implant", system: { quality: "common" } }) };
    const pack = { folders: { contents: [] }, getIndex: async () => [{ _id: "g", name: "Bloodfire Gland / Железа" }], getDocument: async () => doc };
    globalThis.game.packs = { get: k => (k === "warhammer-dbc.implants" ? pack : null) };
    const created = [];
    const crafter = { name: "Гемункул", isOwner: true, createEmbeddedDocuments: async (_t, d) => created.push(...d) };
    const holder = { title: "Bloodfire Gland / Железа", quality: "good", project: {} };
    await Object.create(CraftWorkshop.prototype)._grantCraftedItem(holder, crafter);
    expect(created.length).toBe(1);
    expect(holder.project.itemCreated).toBe(true);
  });
});
