// Перенос «Логис-кельи» в свою папку в уже созданном мире (возвраты QA 25.12):
// Foundry раскладывает компендиумы по packFolders только тем пакам, у которых
// в мире ещё нет папки, — старый мир оставлял книгу на прежнем месте; а у
// «Doom Crusade» старого мира сортировка по алфавиту ставила её между книгами.
import { describe, it, expect } from "vitest";
import { migrateLogisPackFolder } from "../../module/migrations/logis-pack-folder.mjs";

const ORDER = ["Логис-келья", "Основная книга", "Книга Эльдар"];

function world({ logisFolder = false, packFolder = "root", rootSorting = "a" } = {}) {
  const folders = [
    { id: "root", name: "Doom Crusade", type: "Compendium", folder: null, sort: 100000, sorting: rootSorting },
    { id: "core", name: "Основная книга", type: "Compendium", folder: { id: "root" }, sort: 100000 },
    { id: "eld", name: "Книга Эльдар", type: "Compendium", folder: { id: "root" }, sort: 200000 },
    { id: "other", name: "Логис-келья", type: "Item", folder: null, sort: 0 }
  ];
  if (logisFolder) folders.push({ id: "logis", name: "Логис-келья", type: "Compendium", folder: { id: "root" }, sort: 300000 });
  const created = [], updated = [];
  const pack = { folder: folders.find(f => f.id === packFolder) ?? null, configured: null,
    configure(cfg) { this.configured = cfg; } };
  return {
    created, updated, pack,
    deps: {
      folders, pack, childOrder: ORDER,
      createFolder: async data => { created.push(data); const f = { id: "new", ...data, folder: { id: data.folder } }; folders.push(f); return f; },
      updateFolders: async ups => { updated.push(...ups); }
    }
  };
}
const sortOf = (w, id) => w.updated.find(u => u._id === id)?.sort;

describe("migrateLogisPackFolder", () => {
  it("старый мир: создаёт папку, кладёт туда книгу, родителю — «вручную», «Логис-келья» первой", async () => {
    const w = world();
    const r = await migrateLogisPackFolder(w.deps);
    expect(w.created).toEqual([expect.objectContaining({ name: "Логис-келья", type: "Compendium", folder: "root" })]);
    expect(w.pack.configured).toEqual({ folder: "new" });
    expect(w.updated).toContainEqual({ _id: "root", sorting: "m" });
    expect(sortOf(w, "new")).toBeLessThan(sortOf(w, "core") ?? 200000);
    expect(sortOf(w, "core") ?? 200000).toBeLessThan(sortOf(w, "eld") ?? 300000);
    expect(r).toEqual({ moved: true });
  });

  it("папка есть, но стоит последней — переставляется первой", async () => {
    const w = world({ logisFolder: true, packFolder: "logis", rootSorting: "m" });
    await migrateLogisPackFolder(w.deps);
    expect(w.created).toEqual([]);
    expect(w.pack.configured).toBeNull();
    expect(sortOf(w, "logis")).toBe(100000);
    expect(sortOf(w, "core")).toBe(200000);
    expect(sortOf(w, "eld")).toBe(300000);
  });

  it("всё уже на месте — ничего не трогает", async () => {
    const w = world({ logisFolder: true, packFolder: "logis", rootSorting: "m" });
    w.deps.folders.find(f => f.id === "logis").sort = 100000;
    w.deps.folders.find(f => f.id === "core").sort = 200000;
    w.deps.folders.find(f => f.id === "eld").sort = 300000;
    const r = await migrateLogisPackFolder(w.deps);
    expect(w.updated).toEqual([]);
    expect(r).toEqual({ moved: false });
  });

  it("МИ убрал «Doom Crusade» или пака нет — молча пропускает", async () => {
    const w = world();
    w.deps.folders.splice(0, 3);
    expect(await migrateLogisPackFolder(w.deps)).toEqual({ moved: false });
    expect(await migrateLogisPackFolder({ ...world().deps, pack: null })).toEqual({ moved: false });
  });
});
