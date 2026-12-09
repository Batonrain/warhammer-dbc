// module/combat/recent-deaths.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Кто умер, когда и рядом ли» (разведка п.3). Момент смерти пишет
//  sheets/tabs/body.mjs::setDeceased (метка DECEASED_AT_FLAG), возраст в
//  Раундах считает rules/medic-talents.mjs::roundsSinceDeath — тот же, что у
//  Реанимации. Неизвестный момент (смерть отмечена до метки) — null: решает стол.
// ════════════════════════════════════════════════════════════════════════════

import { DECEASED_AT_FLAG } from "../sheets/tabs/death.mjs";
import { roundsSinceDeath, ROUND_SECONDS } from "../rules/medic-talents.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";

const NS = "warhammer-dbc";
export const DAY_ROUNDS = Math.round(86400 / ROUND_SECONDS);

/** Сколько Раундов назад умер актор; null — не мёртв или момент неизвестен. */
export function deathAgeRounds(actor) {
  if (!actor?.getFlag?.(NS, "deceased")) return null;
  const c = globalThis.game?.combat;
  return roundsSinceDeath(actor.getFlag(NS, DECEASED_AT_FLAG), {
    worldTime: globalThis.game?.time?.worldTime, combatId: c?.id ?? null, round: c?.round
  });
}

/** Токены умерших в `radiusM` м от `actor` не раньше `maxRounds` Раундов назад (момент известен). */
export function recentDeathsNear(actor, radiusM, maxRounds) {
  const tok = actor?.getActiveTokens?.(false, true)?.[0];
  if (!tok) return [];
  return tokensWithinRadius(tok, radiusM).filter(t => {
    const age = deathAgeRounds(t.actor);
    return age != null && age <= maxRounds;
  });
}
