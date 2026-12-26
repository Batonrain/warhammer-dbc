// module/migrations/logis-pack-folder.mjs
// «Логис-келья» — первой подпапкой в «Doom Crusade» и в уже созданном мире
// (возвраты QA 25.12). Сервер Foundry раскладывает компендиумы по packFolders
// из system.json только тем пакам, у которых в мире ещё нет папки
// (core.compendiumConfiguration), поэтому старый мир оставлял книгу на
// прежнем месте. Здесь папка создаётся под тем же именем и родителем, что в
// system.json: при следующем запуске сервер узнаёт её по пути
// «Doom Crusade.Логис-келья» и второй не заводит.
// Порядок: в старых мирах у «Doom Crusade» сортировка «по алфавиту» (в
// system.json — «вручную»), и «Логис-келья» вставала между книгами. Родителю
// ставится «вручную», подпапкам — номера по порядку из system.json.
// Ручной перезапуск: game.warhammerDBC.migrateLogisPackFolder()

const PACK_ID = "warhammer-dbc.book-logis";
const ROOT_NAME = "Doom Crusade";
const FOLDER_NAME = "Логис-келья";
const SORT_STEP = 100000; // CONST.SORT_INTEGER_DENSITY

/** Имена подпапок «Doom Crusade» в порядке system.json (packFolders). */
function manifestChildOrder() {
  const root = [...(globalThis.game?.system?.packFolders ?? [])].find(f => f?.name === ROOT_NAME);
  const names = [...(root?.folders ?? [])].map(f => f?.name).filter(Boolean);
  return names.length ? names : [FOLDER_NAME];
}

/** deps — для теста; в игре берутся из game.folders / game.packs / Folder.*. */
export async function migrateLogisPackFolder({
  folders = globalThis.game?.folders?.contents ?? [],
  pack = globalThis.game?.packs?.get(PACK_ID),
  createFolder = data => globalThis.Folder.create(data),
  updateFolders = updates => globalThis.Folder.updateDocuments(updates),
  childOrder = manifestChildOrder()
} = {}) {
  if (!pack) return { moved: false };
  const comp = folders.filter(f => f.type === "Compendium");
  const root = comp.find(f => f.name === ROOT_NAME && !f.folder);
  if (!root) return { moved: false };
  const siblings = comp.filter(f => f.folder?.id === root.id);
  let target = siblings.find(f => f.name === FOLDER_NAME);
  let moved = false;
  if (!target) {
    target = await createFolder({ name: FOLDER_NAME, type: "Compendium", folder: root.id, sorting: "m", sort: 0 });
    siblings.push(target);
  }
  if (pack.folder?.id !== target.id) { await pack.configure({ folder: target.id }); moved = true; }

  // Порядок подпапок: по system.json, «Логис-келья» первой; не названные там — следом, как стояли.
  const order = [FOLDER_NAME, ...childOrder.filter(n => n !== FOLDER_NAME)];
  const rank = f => { const i = order.indexOf(f.name); return i < 0 ? order.length : i; };
  const sorted = [...siblings].sort((a, b) => rank(a) - rank(b) || (Number(a.sort) || 0) - (Number(b.sort) || 0));
  const updates = sorted.map((f, i) => ({ _id: f.id, sort: (i + 1) * SORT_STEP }))
    .filter((u, i) => Number(sorted[i].sort) !== u.sort);
  if (root.sorting !== "m") updates.push({ _id: root.id, sorting: "m" });
  if (updates.length) { await updateFolders(updates); moved = true; }
  return { moved };
}
