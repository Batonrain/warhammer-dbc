// module/migrations/star-systems-v4.mjs
// Перевод Звёздных систем мира на Книгу Пустоты v4 (V6-9, ответ Сергея 7А:
// скриптом, с резервной копией). Ничего не перебрасывает заново: правит только
// то, что в v4 значит другое, и дописывает пустое.
//   • Газовый гигант со старым размером «Огромное» → «Газовый гигант»,
//     гравитация гиганта по шкале v4 (Низкая → Слабая, Нормальная → Сильная,
//     Высокая → Мощная).
//   • Планета или луна с пустыми «Заметками» получает территории, ориентиры
//     и фауну по гл. XV (у живых миров).
// Перед правкой система копируется целиком в папку резервных копий; копии
// помечены флагом, видны только МИ, в обзоре систем и выборе маршрута не участвуют
// (isSystemBackup) и сами не переводятся.
// Ручной перезапуск: game.warhammerDBC.migrateStarSystemsV4()

import { describeWorldLife } from "../rules/world-life.mjs";

const NS = "warhammer-dbc";
/** Резервная копия системы, снятая этим переводом: не часть игры. */
export const isSystemBackup = a => !!a?.flags?.[NS]?.voidV2Backup;
const BACKUP_FOLDER = "Резервные копии систем (Книга Пустоты v2)";
const GIANT_GRAVITY = { low: "weak", normal: "strong", high: "powerful" };

/** Изменения одного тела под v4 (точечные пути system.*) или null. */
export function convertBodyV4(s, dN) {
  const up = {};
  if (s?.bodyType === "gasGiant") {
    if (s.bodySize === "vast") up["system.bodySize"] = "gasGiantStd";
    if (GIANT_GRAVITY[s.gravity]) up["system.gravity"] = GIANT_GRAVITY[s.gravity];
  } else if (["planet", "moon"].includes(s?.bodyType) && !String(s.notes || "").trim()) {
    const life = describeWorldLife({ size: s.bodySize, climate: s.climate, habitability: s.habitability, atmospherePresence: s.atmospherePresence }, dN);
    if (life) up["system.notes"] = life;
  }
  return Object.keys(up).length ? up : null;
}

async function backupFolder() {
  return game.folders.find(f => f.type === "Actor" && f.name === BACKUP_FOLDER)
    ?? Folder.create({ name: BACKUP_FOLDER, type: "Actor" });
}

export async function migrateStarSystemsV4() {
  if (!game.user?.isGM) { ui.notifications?.warn("Перевод систем: только для МИ."); return; }
  let migrated = 0, failed = 0, folder = null;
  for (const actor of game.actors.filter(a => a.type === "starSystem" && !a.getFlag(NS, "voidV2Backup"))) {
    try {
      const updates = actor.items.filter(i => i.type === "celestialBody")
        .map(i => { const up = convertBodyV4(i.system); return up && { _id: i.id, ...up }; })
        .filter(Boolean);
      if (!updates.length) continue;
      folder ??= await backupFolder();
      // Копия с прошлой попытки (перевод сорвался после неё) — вторая не нужна.
      const saved = game.actors.some(a => a.flags?.[NS]?.voidV2Backup === actor.id);
      const data = actor.toObject();
      delete data._id;
      data.ownership = { default: 0 };
      data.name = `${actor.name} (копия v2)`;
      data.folder = folder.id;
      data.flags = { ...data.flags, [NS]: { ...data.flags?.[NS], voidV2Backup: actor.id } };
      if (!saved) await Actor.create(data, { keepEmbeddedIds: true });
      await actor.updateEmbeddedDocuments("Item", updates);
      migrated++;
    } catch (e) {
      failed++;
      console.error(`Warhammer DBC | Перевод систем на v4: сбой на «${actor.name}» (${actor.id}), пропущена:`, e);
    }
  }
  const msg = `Звёздные системы переведены на Книгу Пустоты v4: ${migrated}${failed ? `; ${failed} пропущено из-за ошибок — повтор при следующей загрузке` : ""}. Копии до перевода — в папке «${BACKUP_FOLDER}».`;
  if (migrated || failed) { console[failed ? "warn" : "log"]("Warhammer DBC |", msg); ui.notifications?.[failed ? "warn" : "info"]("Warhammer DBC: " + msg); }
  return { migrated, failed };
}
