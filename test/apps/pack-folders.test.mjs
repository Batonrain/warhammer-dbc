// Старая раскладка компендиумов (warhammer-dbc-9wub): хук системы переносил
// часть паков в папку «Warhammer DBC» мимо дерева packFolders из манифеста.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { packFolderPaths, planLegacyFolders } from "../../module/apps/pack-folders.mjs";

const TREE = [{ name: "Doom Crusade", packs: [], folders: [
  { name: "Основная книга", packs: ["book-core"], folders: [
    { name: "Арсенал", packs: ["weapons", "armor"] },
    { name: "Продвижение", packs: ["talents"] }
  ] },
  { name: "Книга Хаоса", packs: ["bestiary"] }
] }];
const ARSENAL = ["Doom Crusade", "Основная книга", "Арсенал"];

const folder = (id, name, parent = null) => ({ id, name, parent });
const pack = (name, folder, scope = "warhammer-dbc") => ({ id: `${scope}.${name}`, folder });
const LEGACY = [folder("old", "Warhammer DBC"), folder("oldArs", "Арсенал", "old"), folder("oldMisc", "Другое", "old")];
const NEW = [folder("dc", "Doom Crusade"), folder("core", "Основная книга", "dc"), folder("ars", "Арсенал", "core")];

describe("packFolderPaths", () => {
  it("путь к паку идёт от верхней папки дерева", () => {
    expect(packFolderPaths(TREE).get("warhammer-dbc.weapons")).toEqual(ARSENAL);
  });

  it("дерево из множеств (так его отдаёт Foundry) читается так же, как из массивов", () => {
    const sets = nodes => new Set(nodes.map(n => ({ ...n, packs: new Set(n.packs), folders: sets(n.folders ?? []) })));
    expect(packFolderPaths(sets(TREE))).toEqual(packFolderPaths(TREE));
  });
});

describe("planLegacyFolders", () => {
  const plan = (folders, packs) => planLegacyFolders({ tree: TREE, folders, packs });

  it("паки из старой папки едут по манифесту, старая папка с подпапками удаляется", () => {
    const { moves, remove } = plan([...LEGACY, ...NEW], [pack("weapons", "oldArs"), pack("bestiary", "oldMisc"), pack("book-core", "core")]);
    expect(moves).toEqual([
      { pack: "warhammer-dbc.weapons", path: ARSENAL },
      { pack: "warhammer-dbc.bestiary", path: ["Doom Crusade", "Книга Хаоса"] }
    ]);
    expect(remove).toEqual(["oldArs", "oldMisc", "old"]);
  });

  it("пак, который мастер переложил в свою папку или в корень, остаётся на месте", () => {
    const { moves } = plan([...LEGACY, ...NEW, folder("mine", "Моё")], [pack("weapons", "mine"), pack("armor", null), pack("talents", "oldMisc")]);
    expect(moves.map(m => m.pack)).toEqual(["warhammer-dbc.talents"]);
  });

  it("чужой пак в старой подпапке не переезжает и держит её и старую папку", () => {
    const { moves, remove } = plan([...LEGACY, ...NEW], [pack("weapons", "oldArs", "my-module"), pack("bestiary", "oldMisc")]);
    expect(moves.map(m => m.pack)).toEqual(["warhammer-dbc.bestiary"]);
    expect(remove).toEqual(["oldMisc"]);
  });

  it("подпапка, которую мастер завёл внутри старой, остаётся вместе с содержимым", () => {
    const { moves, remove } = plan([...LEGACY, folder("mine", "Моё", "old")], [pack("weapons", "mine")]);
    expect(moves).toEqual([]);
    expect(remove).toEqual(["oldArs", "oldMisc"]);
  });

  it("без старой папки делать нечего, одноимённая вложенная не считается", () => {
    expect(plan(NEW, [pack("weapons", "ars")])).toEqual({ moves: [], remove: [] });
    expect(plan([...NEW, folder("x", "Warhammer DBC", "dc")], [pack("weapons", "x")])).toEqual({ moves: [], remove: [] });
  });
});

// Паки, которые старый хук складывал в «Warhammer DBC» (версия раскладки 6).
it("у каждого пака старой раскладки есть место в манифесте", () => {
  const OLD = ["weapons", "ammunition", "armor", "shields", "armour-systems", "armor-mods", "weapon-mods", "gear", "tools",
    "chemistry", "implants", "traits", "talents", "psychic-powers", "tech-powers", "diseases", "ship-components",
    "vehicle-equipment", "vehicle-traits", "vehicle-weapons", "vehicles", "bestiary"];
  const { packFolders } = JSON.parse(readFileSync(new URL("../../system.json", import.meta.url), "utf8"));
  const paths = packFolderPaths(packFolders);
  expect(OLD.filter(name => !paths.has(`warhammer-dbc.${name}`))).toEqual([]);
});
