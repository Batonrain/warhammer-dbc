// module/apps/actor-control.mjs
// ════════════════════════════════════════════════════════════════════════
//  Контроль чужого токена (wdbc-ux8a) — слой Foundry-действий над чистым
//  module/rules/actor-control.mjs. Общий «Захват контроля встречным WS» удалён
//  (аудит 25.12): ни одно умение его не звало, у каждого источника контроля свой путь.
//
//   Реальная передача Foundry-владения токеном — НЕОБЯЗАТЕЛЬНЫЙ довесок
//      сверх правило-флага (rules/actor-control.mjs::establishControl —
//      тот источник истины, эта передача может молча не сработать без
//      последствий для правил). Actor.ownership правит только GM (Foundry
//      v13, серверная валидация) — тот же relay-приём через game.socket,
//      что уже даёt apps/demon-mount.mjs::defaultBindDemonMountFn (action
//      "bindDemonMount"): не-ГМ клиент просит, активный ГМ у себя исполняет
//      (module/warhammer-dbc.mjs, action "grantActorControlOwnership"/
//      "revokeActorControlOwnership"). Освобождение УДАЛЯЕТ персональный
//      override (helpers/ownership.mjs), а не восстанавливает «прежний
//      уровень» — избегает проблемы «результат недоступен по сокету»
//      (тот же компромисс, что уже принят у bindDemonMount).
// ════════════════════════════════════════════════════════════════════════

import { restoreOwnership } from "../helpers/ownership.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";

/** ГМ — напрямую; иначе просьба ГМу (helpers/gm-socket.mjs, обработчик — module/socket-handlers.mjs). */
export async function requestControlOwnership(targetActor, controllerActor) {
  const userId = _ownerUserIdOf(controllerActor);
  if (!userId) {
    ui.notifications?.warn("Не найден игрок за персонажем-контролёром — реальное владение токеном не передано (флаг контроля всё равно установлен).");
    return { ok: false, reason: "Нет игрока-владельца." };
  }
  if (game.user?.isGM) return grantControlOwnership(targetActor, userId);
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Нет активного МИ — реальное владение токеном не передано, флаг контроля всё равно установлен.");
    return { ok: false, reason: "Нет активного МИ." };
  }
  sendToGM("grantActorControlOwnership", { targetUuid: targetActor.uuid, controllerUserId: userId });
  return { ok: true, relayed: true };
}

/** Пользователь, за которым закреплён этот актор (game.users.character) — null, если такого нет. */
function _ownerUserIdOf(actor) {
  return game.users?.find(u => u.character?.uuid === actor?.uuid)?.id ?? null;
}

/** Сама передача владения — только на стороне активного ГМ (прямой вызов или из сокет-обработчика). */
export async function grantControlOwnership(targetActor, controllerUserId) {
  await targetActor.update({ [`ownership.${controllerUserId}`]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER });
  return { ok: true };
}

/** ГМ — напрямую; иначе сокет-релей. */
export async function requestRevokeControlOwnership(targetActor, controllerActor) {
  const userId = _ownerUserIdOf(controllerActor);
  if (!userId) return { ok: false };
  if (game.user?.isGM) return revokeControlOwnership(targetActor, userId);
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Нет активного МИ — реальное владение токеном осталось у контролирующего игрока, снимите вручную.");
    return { ok: false, reason: "Нет активного МИ." };
  }
  sendToGM("revokeActorControlOwnership", { targetUuid: targetActor.uuid, controllerUserId: userId });
  return { ok: true, relayed: true };
}

/** Удаляет персональный override владения целиком (падает обратно на ownership.default). */
export async function revokeControlOwnership(targetActor, controllerUserId) {
  return { ok: await restoreOwnership(targetActor, [{ id: controllerUserId, level: null }]) };
}
