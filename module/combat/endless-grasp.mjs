// module/combat/endless-grasp.mjs
// Бесконечная Хватка (core стр. 252): «за свободное действие призывать себе в
// руку своё Оружие Наследия, где бы оно ни находилось». Кнопка предмета: оружие
// Наследия актора (system.legacy.active) встаёт в руку тем же приёмом, что у Зова
// (rules/psy-summons.mjs::calledPatch); нужно столько свободных ладоней, сколько рук
// просит оружие (rules/hands.mjs::palmsFree, ::weaponHandsRequired). За столом: неделя заживления руки после наложения и оружие,
// оказавшееся у другого персонажа.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { calledPatch } from "../rules/psy-summons.mjs";
import { palmsFree, weaponHandsRequired } from "../rules/hands.mjs";
import { CANCEL, askChoice } from "./cult-common.mjs";

/** Оружие Наследия актора, ещё не в руке. */
export const legacyWeaponsToCall = actor => [...(actor?.items ?? [])]
  .filter(i => i.type === "weapon" && i.system?.legacy?.active && !i.system?.equipped);

/** Не хватает ладоней под оружие: сколько рук оно просит (0 — хватает). */
export function graspHandsShort(weapon, actor, palms = palmsFree(actor)) {
  const need = Math.max(1, weaponHandsRequired(weapon, actor));
  return need > palms ? need : 0;
}

export async function callLegacyWeapon(item) {
  const actor = item?.actor;
  if (!actor) return ui.notifications.warn("⚠️ Бесконечная Хватка не на персонаже.");
  const list = legacyWeaponsToCall(actor);
  if (!list.length) return ui.notifications.warn("⚠️ Оружия Наследия вне руки у персонажа нет.");
  const palms = palmsFree(actor);
  if (palms < 1) return ui.notifications.warn("⚠️ Свободной руки нет — оружие призвать некуда.");
  let weapon = list[0];
  if (list.length > 1) {
    const id = await askChoice("Бесконечная Хватка", "Какое Оружие Наследия призвать?", list.map(w => ({ value: w.id, label: w.name })));
    weapon = list.find(w => w.id === id);
    if (!weapon) return CANCEL;
  }
  const need = graspHandsShort(weapon, actor, palms);
  if (need) return ui.notifications.warn(`⚠️ «${esc(weapon.name)}» нужно рук: ${need}, свободно: ${palms}.`);
  await weapon.update(calledPatch(weapon));
  await postTestCard(actor, { title: `Бесконечная Хватка — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Свободным действием: «${esc(weapon.name)}» в руке.</div>`] }, { sound: false });
  return undefined;
}
