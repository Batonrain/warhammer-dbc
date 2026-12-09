// module/combat/calculus-logi.mjs
// ════════════════════════════════════════════════════════════════════════
//  Калькулюс Логи — кнопка «▶ Запустить» в «Возможностях сейчас» (запись
//  kind:"script" Таланта, API mech2 → calculusLogiCount). Чистый подсчёт —
//  module/rules/calculus-logi.mjs. Считает токен персонажа на текущей сцене:
//  выделенный, иначе первый найденный. У игрока учитывается и его зрение на
//  канвасе (token.visible) — враг за стеной, которого он не видит, не попадёт
//  в счёт; ГМ видит всех, ему остаются дальность и сектор обзора.
// ════════════════════════════════════════════════════════════════════════

import { countInSight, groupNames } from "../rules/calculus-logi.mjs";
import { cultCard } from "./cult-common.mjs";
import { esc } from "../helpers/utils.mjs";

export async function calculusLogiCount(actor) {
  const placeables = globalThis.canvas?.tokens?.placeables ?? [];
  // Сам актор, а не id: у несвязанных токенов id — прототипа (два NPC с одного прототипа).
  const own = placeables.filter(t => t.actor === actor || (t.actor?.uuid && t.actor.uuid === actor?.uuid));
  const tok = own.find(t => t.controlled) ?? own[0];
  if (!tok) return ui.notifications.warn("⚠️ Калькулюс Логи: токена персонажа нет на сцене — считать не из чего.");
  const grid = globalThis.canvas?.scene?.grid ?? { size: 100, distance: 1 };
  const byDoc = new Map(placeables.map(t => [t.document, t]));
  const isGM = !!globalThis.game?.user?.isGM;
  const res = countInSight(tok.document, placeables.map(t => t.document), grid,
    { visible: isGM ? null : d => byDoc.get(d)?.visible !== false });
  const line = (label, list) => `${label}: <b>${list.length}</b>${list.length ? ` — ${esc(groupNames(list))}` : ""}`;
  await cultCard(actor, "Калькулюс Логи: подсчёт в поле зрения", [
    `Всего в поле зрения: <b>${res.total}</b>`,
    line("Враги", res.enemy),
    line("Союзники", res.ally),
    line("Прочие", res.neutral)
  ], { icon: "🧮" });
  return res;
}
