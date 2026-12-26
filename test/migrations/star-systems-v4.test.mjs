// Перевод Звёздных систем на Книгу Пустоты v4 (V6-9).
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { convertBodyV4, isSystemBackup, migrateStarSystemsV4 } from "../../module/migrations/star-systems-v4.mjs";

const dice = (...seq) => () => seq.shift();

describe("перевод систем на v4", () => {
  it("газовый гигант: старый размер и гравитация — по шкале v4", () => {
    expect(convertBodyV4({ bodyType: "gasGiant", bodySize: "vast", gravity: "high" }))
      .toEqual({ "system.bodySize": "gasGiantStd", "system.gravity": "powerful" });
    expect(convertBodyV4({ bodyType: "gasGiant", bodySize: "gargantuan", gravity: "titanic" })).toBeNull();
  });
  it("планета с пустыми «Заметками» получает ориентиры; заполненные не трогаются", () => {
    // Маленький мёртвый мир: 1d5 = 1 ориентир, 50 → Гора
    expect(convertBodyV4({ bodyType: "planet", bodySize: "small", habitability: "inhospitable", notes: "" }, dice(1, 50)))
      .toEqual({ "system.notes": "<p><b>Ориентиры:</b> Гора</p>" });
    expect(convertBodyV4({ bodyType: "planet", bodySize: "small", notes: "<p>МИ писал</p>" })).toBeNull();
    expect(convertBodyV4({ bodyType: "star" })).toBeNull();
  });
});

describe("резервная копия системы", () => {
  it("видна только МИ, помечена исходной системой; повтор после сбоя вторую копию не делает", async () => {
    const actors = [], prev = { actors: globalThis.game.actors, folders: globalThis.game.folders, user: globalThis.game.user, Actor: globalThis.Actor, Folder: globalThis.Folder };
    let broken = true;
    const items = [{ id: "b1", type: "celestialBody", system: { bodyType: "gasGiant", bodySize: "vast", gravity: "low" } }];
    const sys = { id: "s1", type: "starSystem", name: "Око", flags: {}, items, getFlag: () => undefined,
      toObject: () => ({ _id: "s1", name: "Око", type: "starSystem", ownership: { default: 2 }, flags: {} }),
      updateEmbeddedDocuments: async () => { if (broken) throw new Error("сбой сети"); } };
    actors.push(sys);
    globalThis.game.actors = actors;
    globalThis.game.folders = [{ type: "Actor", name: "Резервные копии систем (Книга Пустоты v2)", id: "f1" }];
    globalThis.game.user = { isGM: true };
    globalThis.Actor = { create: async d => { actors.push({ ...d, id: `copy${actors.length}`, items: [], getFlag: () => d.flags["warhammer-dbc"].voidV2Backup }); } };
    try {
      expect(await migrateStarSystemsV4()).toEqual({ migrated: 0, failed: 1 });
      broken = false;
      expect(await migrateStarSystemsV4()).toEqual({ migrated: 1, failed: 0 });
      const copies = actors.filter(isSystemBackup);
      expect(copies).toHaveLength(1);
      expect(copies[0]).toMatchObject({ ownership: { default: 0 }, flags: { "warhammer-dbc": { voidV2Backup: "s1" } } });
      expect(isSystemBackup(sys)).toBe(false);
    } finally { Object.assign(globalThis.game, { actors: prev.actors, folders: prev.folders, user: prev.user }); globalThis.Actor = prev.Actor; globalThis.Folder = prev.Folder; }
  });
});
