// module/apps/pack-folders.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Уборка старой раскладки компендиумов (warhammer-dbc-9wub).
//
//  Дерево папок задаёт манифест (system.json → packFolders), по нему паки
//  раскладывает сам Foundry при запуске мира. До версии раскладки 7 система
//  переносила 22 пака в свою папку «Warhammer DBC», и библиотек становилось
//  две. Здесь они один раз возвращаются в дерево манифеста, а старая папка
//  удаляется. Паки, которые мастер переложил сам, остаются на месте.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
const VERSION = 7;
const LEGACY_FOLDER = "Warhammer DBC";
const LEGACY_SUBFOLDERS = ["Арсенал", "Продвижение", "Псайкана и Мистика", "Порча и Хаос", "Корабли и техника", "Другое"];

/** Пак → путь его папки в дереве манифеста: "warhammer-dbc.weapons" → ["Doom Crusade", …]. */
export function packFolderPaths(tree, trail = [], paths = new Map()) {
  for (const node of tree ?? []) {
    const path = [...trail, node.name];
    for (const name of node.packs ?? []) paths.set(`${NS}.${name}`, path);
    packFolderPaths(node.folders, path, paths);
  }
  return paths;
}

/**
 * Что переложить из старой папки и какие папки после этого удалить.
 * folders: [{ id, name, parent }], packs: [{ id, folder }] — папки по id, null — корень.
 */
export function planLegacyFolders({ tree, folders, packs }) {
  const legacy = folders.find(f => f.name === LEGACY_FOLDER && !f.parent);
  if (!legacy) return { moves: [], remove: [] };
  const old = [...folders.filter(f => f.parent === legacy.id && LEGACY_SUBFOLDERS.includes(f.name)), legacy].map(f => f.id);
  const paths = packFolderPaths(tree);
  const goes = p => old.includes(p.folder) && paths.has(p.id);
  const moves = packs.filter(goes).map(p => ({ pack: p.id, path: paths.get(p.id) }));

  // Папка удаляется пустой: ни чужих паков, ни папок мастера. Старая — последней.
  const remove = [];
  for (const id of old) {
    const busy = packs.some(p => p.folder === id && !goes(p)) || folders.some(f => f.parent === id && !remove.includes(f.id));
    if (!busy) remove.push(id);
  }
  return { moves, remove };
}

const compendiumFolders = () => game.folders.filter(f => f.type === "Compendium");

/** Папка по пути манифеста; недостающие заводятся. */
async function folderAt(path) {
  let parent = null;
  for (const name of path) {
    const up = parent?.id ?? null;
    parent = compendiumFolders().find(f => f.name === name && (f.folder?.id ?? null) === up)
      ?? await Folder.create({ name, type: "Compendium", folder: up, sorting: "m" });
  }
  return parent;
}

/** Один раз на мир, у активного мастера. */
export async function tidyLegacyPackFolders() {
  if (!game.users.activeGM?.isSelf) return;
  if ((game.settings.get(NS, "packFoldersVersion") || 0) >= VERSION) return;
  const { moves, remove } = planLegacyFolders({
    tree: game.system.packFolders,
    folders: compendiumFolders().map(f => ({ id: f.id, name: f.name, parent: f.folder?.id ?? null })),
    packs: game.packs.map(p => ({ id: p.collection, folder: p.folder?.id ?? null }))
  });
  for (const { pack, path } of moves) await game.packs.get(pack).setFolder(await folderAt(path));
  if (remove.length) await Folder.deleteDocuments(remove);
  await game.settings.set(NS, "packFoldersVersion", VERSION);
  if (moves.length) ui.notifications?.info(`Warhammer DBC: библиотеки собраны в папке «${moves[0].path[0]}».`);
}
