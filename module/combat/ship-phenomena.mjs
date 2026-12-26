// module/combat/ship-phenomena.mjs
// Феномены (Книга Пустоты v4, гл. VIII). Кнопок нет (макет за UI), команды:
//   game.warhammerDBC.shipEnvironment(actor, { phenomenon: "nebula", towing: false })
//     — корабль в области: штраф авгурам и Тихий ход считаются на листе сами;
//   game.warhammerDBC.shipCrossPhenomenon(actor, "asteroids", { pilot: 40, nav: 35 })
//     — проход: тесты Operate (Voidship) + MN и Navigation (Stellar) + DT
//       (числа — навыки рулевого и навигатора), урон в HI ставится сам.

import { PHENOMENA, crossPhenomenon } from "../rules/ship-phenomena.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const pickShip = actor => {
  const ship = actor ?? canvas?.tokens?.controlled?.[0]?.actor ?? null;
  if (ship?.type !== "ship") { ui.notifications.warn("Выберите корабль."); return null; }
  return ship;
};

export async function shipEnvironment(actor, { phenomenon = "", towing = false } = {}) {
  const ship = pickShip(actor);
  if (!ship) return;
  if (phenomenon && !PHENOMENA[phenomenon]) return ui.notifications.warn(`Нет такого феномена: ${phenomenon}.`);
  await ship.setFlag(NS, "shipEnvironment", { phenomenon, towing: !!towing });
  const ph = PHENOMENA[phenomenon];
  ui.notifications.info(`${ship.name}: ${ph ? ph.label : "открытый космос"}${towing ? ", цель на буксире" : ""}.`);
}

export async function shipCrossPhenomenon(actor, key, { pilot = 0, nav = 0 } = {}) {
  const ship = pickShip(actor);
  if (!ship) return;
  const ph = PHENOMENA[key];
  if (!ph) return ui.notifications.warn(`Нет такого феномена: ${key}.`);
  const ch = ship.system.derived?.chars || {};
  const rolls = [], lines = [];
  const test = async (label, base, char, mod) => {
    const t = (Number(base) || 0) + (Number(char) || 0) + mod;
    const r = await new Roll("1d100").evaluate();
    rolls.push(r);
    const o = testOutcome(r.total, t);
    lines.push(`<div class="roll-threshold">${label} (${t}): ${r.total} — ${o.success ? "Успех" : "Провал"} ${o.deg}.</div>`);
    return { success: o.success, degrees: o.deg };
  };
  const p = ph.pilotMod !== undefined ? await test("Operate (Voidship) + MN", pilot, ch.manoeuvrability, ph.pilotMod) : null;
  const n = ph.navMod !== undefined ? await test("Navigation (Stellar) + DT", nav, ch.detection, ph.navMod) : null;
  const res = crossPhenomenon(key, { pilot: p, nav: n });
  if (res.damageDice) {
    const d = await new Roll(res.damageDice).evaluate();
    rolls.push(d);
    const hi = Number(ship.system.hullIntegrity?.value) || 0;
    await ship.update({ "system.hullIntegrity.value": Math.max(0, hi - d.total) });
    lines.push(`<div class="roll-threshold"><b>Урон ${res.damageDice} = ${d.total}</b> (щиты не спасают): HI ${hi} → ${Math.max(0, hi - d.total)}.</div>`);
  }
  if (res.delayDays) lines.push(`<div class="roll-threshold">Задержка в пути: +${res.delayDays} дн.</div>`);
  if (!res.damageDice && !res.delayDays) lines.push(`<div class="roll-threshold">Прошли без потерь.</div>`);
  return postTestCard(ship, { icon: "☄️", title: `${esc(ship.name)}: ${ph.label}`, lines }, { rolls });
}
