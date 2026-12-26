// module/combat/ship-node-states.mjs
// Хуки пожара и разгерметизации узлов корабля (расчёт — rules/ship-node-states.mjs):
// потери экипажа при возгорании/разгерметизации и порча узла в конце СХ, если
// пожар не потушен. Пишет только активный ГМ.

import { NODE_STATE_LOSSES, nodeStateEvent, fireTurnEnd, crewAfterLoss } from "../rules/ship-node-states.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

async function crewLossCard(ship, node, kind) {
  const loss = NODE_STATE_LOSSES[kind];
  const cp = await new Roll(loss.cp).evaluate();
  const cm = await new Roll(loss.cm).evaluate();
  const upd = crewAfterLoss(ship.system.crew, cp.total, cm.total);
  await ship.update(upd);
  await postTestCard(ship, {
    icon: kind === "fire" ? "🔥" : "💨",
    title: `${esc(ship.name)}: ${loss.label} — ${esc(node.name)}`,
    lines: [`<div class="roll-threshold">Экипаж: CP −${cp.total} (${loss.cp}) → ${upd["system.crew.population"]}, CM −${cm.total} (${loss.cm}) → ${upd["system.crew.morale"]}</div>`,
      kind === "fire" ? `<div class="roll-threshold" style="font-size:0.82em;">Не потушен до конца СХ корабля — узел повреждён, огонь перекинется на соседний узел. Тушение пожара: Command(F) −10; или выстудить отсек (разгерметизировать).</div>` : ""]
  }, { rolls: [cp, cm] });
}

export function registerShipNodeStateHooks() {
  Hooks.on("preUpdateItem", (item, changes, options) => {
    const s = changes.system || {};
    if (item.type === "component" && ("onFire" in s || "depressurized" in s)) {
      options.whPrevNodeFlags = { onFire: !!item.system.onFire, depressurized: !!item.system.depressurized };
    }
  });
  Hooks.on("updateItem", async (item, _changes, options) => {
    if (!game.users.activeGM?.isSelf || item.type !== "component" || item.actor?.type !== "ship") return;
    if (!options.whPrevNodeFlags) return;
    const kind = nodeStateEvent(options.whPrevNodeFlags, item.system);
    if (kind) await crewLossCard(item.actor, item, kind);
  });
  // Конец СХ корабля (бой перешёл к следующему участнику): непотушенный пожар портит узел.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf || options?.direction < 0) return;   // «Предыдущий Ход» — не конец СХ
    if (changed?.round === undefined && changed?.turn === undefined) return;
    const prevId = combat.previous?.combatantId;
    const ship = prevId ? combat.combatants.get(prevId)?.actor : null;
    if (ship?.type !== "ship") return;
    const { updates, burnt } = fireTurnEnd(ship.items.filter(i => i.type === "component"));
    if (!updates.length) return;
    await ship.updateEmbeddedDocuments("Item", updates);
    await postTestCard(ship, {
      icon: "🔥", title: `${esc(ship.name)}: пожар не потушен`,
      lines: [`<div class="roll-threshold">Повреждены: <b>${burnt.map(esc).join(", ")}</b>. Огонь переходит на соседний узел — МИ отмечает новый очаг (снова CP −1d5, CM −1d10).</div>`]
    });
  });
}
