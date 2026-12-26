// Находка Аудита 25.12: свой Родной мир, добавленный МИ в компендиум, при выборе
// не давал ничего и стирал прежний мир. Теперь кладётся запись компендиума как есть.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { applyHomeworldPicks } from "../../module/apps/homeworlds.mjs";
import { refreshPackCaches } from "../../module/apps/origin-shared.mjs";

describe("свой Родной мир из компендиума", () => {
  it("кладётся на лист вместо прежнего; неизвестный ключ прежний мир не трогает", async () => {
    const custom = { name: "Мир-Кузня Тест", type: "homeworld", system: { key: "forgeTest" } };
    const index = { contents: [{ _id: "c1", name: custom.name, system: { key: "forgeTest" }, uuid: "Compendium.x.c1" }] };
    globalThis.game.packs = { get: () => ({ getIndex: async () => index }) };
    globalThis.fromUuid = async u => (u === "Compendium.x.c1" ? { toObject: () => ({ _id: "c1", ...custom }) } : null);
    await refreshPackCaches();

    const items = [{ id: "old", type: "homeworld", name: "Улей", getFlag: () => null, system: { key: "hive" } }];
    const created = [];
    const actor = {
      uuid: "Actor.a", system: { skills: {}, groupSkills: {} },
      items: Object.assign(items, { find: items.find.bind(items), filter: items.filter.bind(items) }),
      update: async () => {}, deleteEmbeddedDocuments: async (_t, ids) => { for (const id of ids) items.splice(items.findIndex(i => i.id === id), 1); },
      createEmbeddedDocuments: async (_t, data) => { created.push(...data); return []; }
    };
    await applyHomeworldPicks(actor, "nope", {});
    expect(items.length).toBe(1);
    await applyHomeworldPicks(actor, "forgeTest", {});
    expect(items.length).toBe(0);
    expect(created[0].name).toBe("Мир-Кузня Тест");
    expect(created[0]._id).toBeUndefined();
  });
});
