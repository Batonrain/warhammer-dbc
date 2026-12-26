// module/combat/ship-possessed.mjs
// Одержимый узел (Книга Пустоты v4, гл. XI). Кнопки нет (макет за UI), команда:
//   game.warhammerDBC.shipPossessNode(корабль, узел, { source: "distortion" | "ritual", successes })
// Бросает демона, его Inf и очки черт, пишет их во флаг узла и в чат. Узел
// сверх предела DP.b. уничтожается, демон уходит в варп.

import { POSSESSED_NODE_DAEMONS, POSSESSED_NODE_TRAITS, possessedNodeMax, possessedTraitPoints, possessedTraitCost } from "../rules/ship-possessed.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

export async function shipPossessNode(ship, node, { source = "distortion", successes = 0 } = {}) {
  if (ship?.type !== "ship") return ui.notifications.warn("Выберите корабль.");
  const item = typeof node === "string" ? ship.items.get(node) ?? ship.items.getName(node) : node;
  if (item?.type !== "component") return ui.notifications.warn("Укажите узел корабля.");
  const dp = Number(ship.system.defilement) || 0;
  const der = ship.system.derived?.defilement || {};
  const max = possessedNodeMax(dp, !!der.isDaemon);
  const counted = ship.items.filter(i => i.type === "component" && i.id !== item.id && i.getFlag(NS, "possessed")
    && !(i.getFlag(NS, "possessed").traits || []).includes("settled")).length;
  if (counted + 1 > max) {
    await item.update({ "system.status": "destroyed" });
    return postTestCard(ship, { icon: "👁", title: `${esc(ship.name)}: ${esc(item.name)} — демон изгнан`,
      lines: [`<div class="roll-threshold">Одержимых узлов уже ${counted} при пределе DP.b. ${max}: демон изгнан в варп, узел Уничтожен.</div>`] });
  }
  const rDaemon = await new Roll("1d5").evaluate();
  const daemon = POSSESSED_NODE_DAEMONS[rDaemon.total - 1];
  const rSlot = await new Roll("1d5").evaluate();
  const rInf = await new Roll(POSSESSED_NODE_DAEMONS[rSlot.total - 1].inf).evaluate();
  const rolls = [rDaemon, rSlot, rInf];
  let base = Number(successes) || 0;
  if (source !== "ritual") { const r = await new Roll("1d5").evaluate(); rolls.push(r); base = r.total; }
  const points = possessedTraitPoints({ base, dp, inf: rInf.total });
  await item.setFlag(NS, "possessed", { god: daemon.key, inf: rInf.total, points, traits: [] });
  const affordable = POSSESSED_NODE_TRAITS.filter(t => possessedTraitCost(t.key, daemon.key) <= points)
    .map(t => `${esc(t.label)} (${possessedTraitCost(t.key, daemon.key)})`).join(", ");
  return postTestCard(ship, { icon: "👁", title: `${esc(ship.name)}: ${esc(item.name)} одержим`,
    lines: [`<div class="roll-threshold"><b>${esc(daemon.label)}</b>, Inf ${rInf.total}. Очков черт: <b>${points}</b> (${source === "ritual" ? "Успехи ритуала" : "1d5"} ${base} + DP.b. ${Math.floor(dp / 10)} + Inf.b. ${Math.floor(rInf.total / 10)}).</div>`,
      `<div class="roll-threshold" style="font-size:0.85em;">По карману: ${affordable || "ничего"}. Возбуждённый демон (крит, бунт) пытается вырваться тестом Inf; чинят Forbidden Lore (Daemons)(W); Владычество над узлом −10.</div>`] },
  { rolls, whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), ignoreRollMode: true });
}
