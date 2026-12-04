// module/combat/possession-maw.mjs
// Дар «Огромная Пасть» (core стр. 131): «Когда он успешно попадает атакой укусом, Одержимый может сразу
// после нанесения урона провести против цели Захват. Он также может выбрать не наносить урон укусом».

import { esc } from "../helpers/utils.mjs";
import { itemHasName, manifestedGift } from "../rules/predicates.mjs";

/** Это укус Огромной Пасти проявленного Одержимого. */
export function isMassiveMawBite(actor, weapon) {
  if (!weapon || !manifestedGift(actor, "Огромная Пасть")) return false;
  const srcId = weapon.flags?.["warhammer-dbc"]?.grantedByItem;
  const src = srcId ? [...(actor?.items ?? [])].find(i => i.id === srcId) : null;
  return !!src && itemHasName(src, "Massive Maw");
}

/** Строка карточки попадания. */
export function mawNote(actor, target) {
  if (!target) return "";
  return `🦷 Огромная Пасть: сразу после урона можно провести Захват (урон укуса можно не применять). <button type="button" class="wh-maw-grapple-btn" data-attacker-uuid="${esc(actor?.uuid ?? "")}" data-target-uuid="${esc(target.uuid ?? "")}">Захват</button>`;
}

/** Клик: обычный Захват после попадания (combat/grapple.mjs). */
export async function mawGrapple(attackerUuid, targetUuid) {
  const doc = await fromUuid(attackerUuid).catch(() => null);
  const actor = doc?.actor ?? doc;
  const tdoc = await fromUuid(targetUuid).catch(() => null);
  const target = tdoc?.actor ?? tdoc;
  if (!actor?.isOwner || !target) { ui.notifications?.warn("⚠️ Захват: нет прав на атакующего или цель не найдена."); return false; }
  const { applyGrappleOnHit } = await import("./grapple.mjs");
  await applyGrappleOnHit(actor, { actor: target }, true, { technique: "grapple" });
  return true;
}
