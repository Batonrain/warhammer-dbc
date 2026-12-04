// module/rules/flight-combined.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Полёт (книга, стр. 30; core-12-m п.11.1): «Все тесты Acrobatics/Dodge на
//  любой высоте — комбинированные с Operate (Aeronautica)(A), теми же
//  модификаторами». Комбинированный — один бросок, Порог меньший из двух
//  (rules/test-kind.mjs::combinedThreshold).
//
//  Здесь — Порог Operate (Aeronautica) с теми же модификаторами, что у
//  Уклонения: из Порога Уклонения вычитается бонус ранга Dodge и прибавляется
//  бонус ранга Aeronautica (у Навыка группы он = total − A; не изучен — −20).
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

import { combinedThreshold } from "./test-kind.mjs";

export const FLIGHT_COMBINED_ALTITUDES = ["ground", "low", "high"];
export const AERONAUTICA_RE = /aero|авиа|аэро/i;

/** Бонус ранга Operate (Aeronautica) поверх A: изучен — total − A, нет — −20. */
export function aeronauticaRankBonus(actor) {
  const ag = Number(actor?.system?.characteristics?.ag?.total) || 0;
  const list = actor?.system?.groupSkills?.operate;
  const hit = Array.isArray(list) ? list.find(e => AERONAUTICA_RE.test(String(e?.specialty || e?.name || ""))) : null;
  return hit && hit.total != null ? (Number(hit.total) || 0) - ag : -20;
}

/**
 * Комбинированный Порог Уклонения в полёте или null (не летит).
 * @param {object} actor
 * @param {{threshold:number, rankBonus:number}} dodge — из combat/defense.mjs::dodgeProfile
 */
export function flightCombinedDodge(actor, { threshold, rankBonus = 0 }) {
  if (!FLIGHT_COMBINED_ALTITUDES.includes(actor?.system?.movement?.altitude)) return null;
  const aero = (Number(threshold) || 0) - (Number(rankBonus) || 0) + aeronauticaRankBonus(actor);
  return { threshold: combinedThreshold(threshold, aero), aero };
}
