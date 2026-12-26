// module/combat/colony-income.mjs
// Месяц дохода колонии (Книга Пустоты v4, гл. XV «Доход колонии», «Истощение»).
// Кнопки нет (лист тела за UI), команда:
//   game.warhammerDBC.colonyIncome(тело, "ore" | "promethium" | …, { gentle })
// Бросает Грузы по численности (system.population.size), уменьшает Изобилие
// ресурса по Таблице Истощения и пишет карточку ГМу.

import { colonyIncome as incomeRow, depletion } from "../rules/resource-gen.mjs";
import { abundanceLevel } from "../rules/ship-survey.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

export async function colonyIncome(body, resource, { gentle = false } = {}) {
  if (!["celestialBody", "planet"].includes(body?.type)) return ui.notifications.warn("Укажите небесное тело или планету с колонией.");
  const size = cap(String(body.system.population?.size || "").trim());
  const row = incomeRow(size);
  if (!row) return ui.notifications.warn(`Численность «${size || "—"}» не из Таблицы Дохода колонии.`);
  const before = Number(body.system.resources?.[resource]) || 0;
  if (!before) return ui.notifications.warn("У тела нет такого ресурса.");
  const loss = depletion(row.large ? "large" : "small", undefined, { gentle: gentle && resource === "organics" });
  const after = Math.max(0, before - loss);
  await body.update({ [`system.resources.${resource}`]: after });
  const actor = body.type === "planet" ? body : (body.parent ?? null);
  return postTestCard(actor, { icon: "⛏", title: `${esc(body.name)}: доход колонии`,
    lines: [`<div class="roll-threshold">${esc(size)} (${row.large ? "большая" : "небольшая"} колония): <b>${row.cargo}</b> Груз(а) сырья, реквизиция в системе +${row.requisition}.</div>`,
      `<div class="roll-threshold">Изобилие ${before} → ${after} (${abundanceLevel(after)?.label || ""}), истощение ${loss}.</div>`] },
  { whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), ignoreRollMode: true });
}
