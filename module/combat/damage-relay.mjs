// module/combat/damage-relay.mjs
// «Применить урон» по чужому токену (QA 19.12): игрок не вправе писать в NPC, поэтому
// просит активного ГМа. По сокету идёт не урон, а номер кнопки на карточке: числа и
// свойства ГМ читает со СВОЕЙ копии карточки, подменить их с клиента нельзя.

import { sendToGM } from "../helpers/gm-socket.mjs";
import { applyDamageToActor } from "./damage.mjs";

const BTN = ".wh-apply-dmg-btn";

/** Применить урон кнопки карточки: свой/ГМ — сам, чужой — через ГМа. `target` — токен, документ токена или актор. */
export async function applyCardDamage(target, damageData) {
  const actor = target?.actor ?? target?.document?.actor ?? target;
  if (!actor) return;
  if (game.user?.isGM || actor.isOwner !== false) return applyDamageToActor(actor, damageData);
  if (!game.users?.activeGM) {
    return void ui.notifications.warn(`⚠️ ${actor.name} не ваш, а Мастера нет в игре — применить урон некому.`);
  }
  const message = game.messages?.get(damageData.sourceMessageId);
  if (!message || !(damageData.cardButton >= 0) || !mayApply(message, damageData.attackerUuid, game.user)) {
    return void ui.notifications.warn(`⚠️ ${actor.name} не ваш: урон этой атаки применяет атакующий или Мастер.`);
  }
  sendToGM("cardDamage", { messageId: message.id, button: damageData.cardButton,
    targetUuid: (target.document ?? target).uuid, shieldOutOfArc: !!damageData.shieldOutOfArc });
  ui.notifications.info(`Урон по ${actor.name} передан Мастеру и применяется.`);
}

/** Просить вправе автор карточки или владелец атакующего. */
function mayApply(message, attackerUuid, user) {
  if (message.author?.id === user?.id) return true;
  try {
    const doc = attackerUuid ? fromUuidSync(attackerUuid) : null;
    return !!(doc?.actor ?? doc)?.testUserPermission?.(user, "OWNER");
  } catch { return false; }
}

/** Сокет (ГМ): нажать ту же кнопку на своей копии карточки по названной цели. */
export async function applyCardDamageRelay(data, requester) {
  const message = game.messages?.get(data?.messageId);
  const btn = [...((await message?.renderHTML?.())?.querySelectorAll(BTN) ?? [])][data?.button];
  if (!btn || !mayApply(message, btn.dataset.attackerUuid, requester)) {
    console.warn(`Warhammer DBC | cardDamage отклонён`, data);
    return false;
  }
  const box = btn.closest(".roll-dmg-hit-group")?.querySelector(".wh-shield-out-of-arc-checkbox");
  if (box) box.checked = !!data.shieldOutOfArc;
  btn.dataset.relayTarget = String(data.targetUuid ?? "");
  btn.click();
  return true;
}
