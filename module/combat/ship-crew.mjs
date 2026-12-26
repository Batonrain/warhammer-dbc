// module/combat/ship-crew.mjs
// Попытка бунта (Книга Пустоты v4, гл. VI «Бунт»): CM корабля опустилась до 70, 40
// или 10 — капитан проходит Command(F) +0. В бою тест откладывается до конца боя,
// и за один бой бросается только один. Пишет только активный ГМ.

import { mutinyThresholdsCrossed, crewPenalties } from "../rules/ship-crew.mjs";
import { shieldsReset } from "../rules/ship-power.mjs";
import { cargoLostOnHullHit, passengersLostOnCrewLoss } from "../rules/ship-supplies.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

function mutinyCard(ship, thresholds) {
  const crew = crewPenalties(ship.system.crew?.population, ship.system.crew?.morale);
  const mod = crew.command + crew.commandF;
  return postTestCard(ship, {
    icon: "⚠️", title: `${esc(ship.name)}: попытка бунта`,
    lines: [`<div class="roll-threshold">Мораль экипажа опустилась до порога ${thresholds.join(", ")}. Капитан проходит <b>Command(F) +0</b>${mod ? `, со штрафом экипажа <b>${mod}</b>` : ""}; Провал — часть экипажа поднимает бунт.</div>`,
      `<div class="roll-threshold" style="font-size:0.82em;">Подавить: встречный Command(F) (CP и CM −1d5), Charm(F) (CM −1d10) или Intimidate(W) (CM −1d10). Бунтовщики выиграли на 4+ Успеха — корабль потерян.</div>`]
  });
}

const inCombat = ship => (game.combats ?? []).some(c => c.started && c.combatants.some(cb => cb.actor?.id === ship.id));

export function registerShipCrewHooks() {
  // Новый Корпус на корабле с пустой Прочностью: текущая и максимум = Прочность Корпуса.
  Hooks.on("createItem", async item => {
    const ship = item.parent;
    if (!game.users.activeGM?.isSelf || item.type !== "shipHull" || ship?.type !== "ship") return;
    if ((Number(ship.system.hullIntegrity?.value) || 0) > 0) return;
    const max = Number(ship.system.derived?.hullIntegrityMax) || 0;
    if (max > 0) await ship.update({ "system.hullIntegrity.value": max, "system.hullIntegrity.max": max });
  });
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (actor.type !== "ship") return;
    if (changes.system?.crew && "morale" in changes.system.crew) options.whPrevMorale = Number(actor.system.crew?.morale);
    if (changes.system?.crew && "population" in changes.system.crew) options.whPrevPop = Number(actor.system.crew?.population);
    if (changes.system?.hullIntegrity && "value" in changes.system.hullIntegrity) {
      options.whPrevHi = Number(actor.system.hullIntegrity?.value);
      // Корабль, собранный до учёта Прочности (максимум не записан): с первой правки его
      // Прочность ведётся, иначе на нуле он не становился полуразрушенным (rules/ship.mjs, hiTracked).
      const max = Number(actor.system.derived?.hullIntegrityMax) || 0;
      if (max > 0 && !(Number(actor.system.hullIntegrity?.max) > 0) && Number(changes.system.hullIntegrity.value) !== options.whPrevHi)
        changes.system.hullIntegrity.max = max;
    }
    // Щиты подняли вручную — полностью: лист шлёт форму целиком, поэтому сверяется прежнее значение.
    if (changes.system?.voidShieldsDown === false && actor.system.voidShieldsDown && !("shieldsHalf" in changes.system))
      Object.assign(changes.system, { shieldsHalf: false, shieldsSpent: 0 });
  });
  // Перевозки (гл. VIII): потеря HI грозит грузу, падение CP — пассажирам.
  Hooks.on("updateActor", async (actor, _changes, options) => {
    if (!game.users.activeGM?.isSelf || actor.type !== "ship") return;
    const der = actor.system.derived || {};
    if (options.whPrevHi !== undefined && Number(actor.system.hullIntegrity?.value) < options.whPrevHi && (der.lc?.used || 0) > 0) {
      const r = await new Roll("1d100").evaluate();
      if (cargoLostOnHullHit(r.total)) await postTestCard(actor, { icon: "📦", title: `${esc(actor.name)}: груз повреждён`,
        lines: [`<div class="roll-threshold">1d100 = ${r.total}: уничтожен 1 LC случайного (или выбранного МИ) груза вне грузовых узлов. Каждый крит, кроме 3, 4 и 7, — ещё бросок, на 76–00 ещё 1 LC.</div>`] },
        { rolls: [r], whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), ignoreRollMode: true });
    }
    const pax = Number(actor.system.passengersAboard) || 0;
    if (options.whPrevPop !== undefined && Number(actor.system.crew?.population) < options.whPrevPop && pax > 0) {
      const r = await new Roll("1d100").evaluate();
      if (passengersLostOnCrewLoss(r.total)) {
        await actor.update({ "system.passengersAboard": pax - 1 });
        await postTestCard(actor, { icon: "🧳", title: `${esc(actor.name)}: гибнут пассажиры`,
          lines: [`<div class="roll-threshold">1d100 = ${r.total}: погибли пассажиры на 1 PC (около 100 человек). На борту осталось PC ${pax - 1}.</div>`] },
          { rolls: [r], whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), ignoreRollMode: true });
      }
    }
  });
  Hooks.on("updateActor", async (actor, _changes, options) => {
    if (!game.users.activeGM?.isSelf || actor.type !== "ship" || options.whPrevMorale === undefined) return;
    const crossed = mutinyThresholdsCrossed(options.whPrevMorale, actor.system.crew?.morale);
    if (!crossed.length) return;
    if (inCombat(actor)) {
      const pending = [...new Set([...(actor.getFlag(NS, "mutinyPending") || []), ...crossed])].sort((a, b) => b - a);
      await actor.setFlag(NS, "mutinyPending", pending);
    } else await mutinyCard(actor, crossed);
  });
  // Конец боя: один тест на бунт за все пороги этого боя.
  Hooks.on("deleteCombat", async combat => {
    if (!game.users.activeGM?.isSelf) return;
    for (const cb of combat.combatants) {
      const ship = cb.actor;
      if (ship?.type !== "ship") continue;
      const shields = shieldsReset(ship.system);
      if (shields) await ship.update(shields);
      const pending = ship.getFlag(NS, "mutinyPending");
      if (!pending?.length) continue;
      await ship.unsetFlag(NS, "mutinyPending");
      await mutinyCard(ship, pending);
    }
  });
}
