// module/combat/ship-repair.mjs
// Длительный ремонт силами экипажа (Книга Пустоты v4, гл. VIII): N недель тестов
// Tech-Use(I) +0, итог в чат, HI и узлы правятся сами. Кнопки нет (макет за UI):
//   game.warhammerDBC.shipCrewRepair(actor, { weeks: 3, techUse: 45 })

import { crewRepair, repairedNodeUpdates } from "../rules/ship-repair.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

export async function shipCrewRepair(actor, { weeks = 1, techUse = 30 } = {}) {
  const ship = actor ?? canvas?.tokens?.controlled?.[0]?.actor ?? null;
  if (ship?.type !== "ship") return ui.notifications.warn("Выберите корабль.");
  const n = Math.max(1, Math.floor(Number(weeks) || 1));
  const rolls = [], results = [];
  for (let i = 0; i < n; i++) {
    const r = await new Roll("1d100").evaluate();
    rolls.push(r);
    const o = testOutcome(r.total, Number(techUse) || 0);
    results.push({ success: o.success, degrees: o.deg });
  }
  const goodWeeks = results.filter(w => w.success).length;
  const d5 = [];
  for (let i = 0; i < goodWeeks; i++) { const r = await new Roll("1d5").evaluate(); rolls.push(r); d5.push(r.total); }
  const der = ship.system.derived || {};
  const res = crewRepair(results, d5, { hi: ship.system.hullIntegrity?.value, hiMax: der.hullIntegrityMax, easyToRepair: der.crewMods?.repairHiBonus });
  let fixed = 0;
  if (res.ok) {
    await ship.update({ "system.hullIntegrity.value": res.hi });
    const upd = repairedNodeUpdates(ship.items.filter(i => i.type === "component"));
    if (upd.length) await ship.updateEmbeddedDocuments("Item", upd);
    fixed = upd.length;
  }
  const line = results.map((w, i) => `${i + 1}: ${w.success ? "✔" : "✘"}${w.degrees}`).join(", ");
  return postTestCard(ship, {
    icon: "🔧", title: `${esc(ship.name)}: ремонт силами экипажа — ${n} нед.`,
    lines: [`<div class="roll-threshold">Tech-Use ${Number(techUse) || 0}: ${line}. Успехов ${res.successes}, Провалов ${res.failures}.</div>`,
      res.ok
        ? `<div class="roll-threshold"><b>Ремонт удался:</b> HI +${res.restored} (теперь ${res.hi}); в строй вернулось узлов: ${fixed}. Уничтоженные узлы нужно заменить.</div>`
        : `<div class="roll-threshold"><b>Ремонт не удался:</b> Провалов больше, чем Успехов.</div>`]
  }, { rolls });
}
