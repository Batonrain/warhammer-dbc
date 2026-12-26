// module/combat/ship-fleet.mjs
// Карточки флотилий (Книга Пустоты v4, гл. VII): приказ корабля-НИП и упрощённый
// крит. Кнопок на листе пока нет (макет за UI) — вызываются из макроса:
//   game.warhammerDBC.shipOrder(actor, "targetLock")
//   game.warhammerDBC.shipNpcCrit(actor, { bonus: 1 })

import { SHIP_ORDERS, orderEffect, crewSkill, npcCritResult } from "../rules/ship-fleet.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const shipOf = a => a ?? canvas?.tokens?.controlled?.[0]?.actor ?? null;

/** Приказ союзнику/вассалу вместо Длительных Действий: без броска, эффект по CR. */
export async function shipOrder(actor, key) {
  const ship = shipOf(actor);
  if (ship?.type !== "ship") return ui.notifications.warn("Выберите корабль.");
  if (!SHIP_ORDERS[key]) return ui.notifications.warn(`Нет приказа «${key}». Есть: ${Object.keys(SHIP_ORDERS).join(", ")}.`);
  const skill = crewSkill(ship.system.crew?.rating);
  const fx = orderEffect(key, skill);
  return postTestCard(ship, {
    icon: "📯", title: `${esc(ship.name)}: приказ «${esc(fx.name)}»`,
    lines: [`<div class="roll-threshold">${esc(fx.text)}</div>`,
      `<div class="roll-threshold" style="font-size:0.82em;">Выучка экипажа: ${skill} (бонус ${fx.crBonus}). Приказ заменяет Длительные Действия, броска нет.</div>`]
  });
}

/** Упрощённый крит корабля-НИП: 1d5 + бонус (Havoc и т.п.). */
export async function shipNpcCrit(actor, { bonus = 0 } = {}) {
  const ship = shipOf(actor);
  if (ship?.type !== "ship") return ui.notifications.warn("Выберите корабль.");
  const roll = await new Roll(`1d5 + ${Number(bonus) || 0}`).evaluate();
  const r = npcCritResult(roll.total);
  return postTestCard(ship, {
    icon: "💥", title: `${esc(ship.name)}: критическое попадание (НИП) — ${r.index}`,
    lines: [`<div class="roll-threshold">${esc(r.text)}</div>`]
  }, { rolls: [roll] });
}
