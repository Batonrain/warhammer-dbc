// module/apps/route-sync.mjs
// Синхронизация варп-маршрутов (Книга Пустоты v4, V6-3). Ссылки хранятся по
// UUID, поэтому переименование ничего не ломает; удаление чистится здесь:
// удалена Звёздная система — маршрут освобождает её конец; удалён мировой
// маршрут — Проводники забывают его. Делает только активный ГМ (у игрока нет
// прав на чужие документы), один раз на всё удаление.

import { routeDetachUpdate, prunedKnownRoutes } from "../rules/warp-route.mjs";

export async function onStarSystemDeleted(actor) {
  if (actor?.type !== "starSystem" || !game.users.activeGM?.isSelf) return;
  const updates = game.items.filter(i => i.type === "warpRoute")
    .map(r => { const up = routeDetachUpdate(r.system, actor.uuid); return up && { _id: r.id, ...up }; })
    .filter(Boolean);
  if (updates.length) await Item.updateDocuments(updates);
}

export async function onWarpRouteDeleted(item) {
  if (item?.type !== "warpRoute" || item.parent || !game.users.activeGM?.isSelf) return;
  const updates = game.actors
    .map(a => { const next = prunedKnownRoutes(a.system?.knownRoutes, item.uuid); return next && { _id: a.id, "system.knownRoutes": next }; })
    .filter(Boolean);
  if (updates.length) await Actor.updateDocuments(updates);
}
