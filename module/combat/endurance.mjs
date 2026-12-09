// module/combat/endurance.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Превозмогание / Endurance (Таланты Дредноутов, Книга Машин стр. 58): «Когда
//  пилот или Дредноут получает непоглощённый урон хотя бы 3 раза с конца своего
//  предыдущего Хода, он может потратить 1 Очко Бесчестия, чтобы восстановить
//  всё потерянное с конца его прошлого Хода Здравомыслие, получить иммунитет к
//  потере Здравомыслия до конца своего следующего Хода, и восстановить 2d10».
//
//  Счётчик и Здравомыслие на конец Хода — флаг пилота enduranceTrack (пишет урон
//  по Дредноуту и по самому пилоту, обновляет конец Хода). Иммунитет — число
//  оставшихся концов Хода (enduranceImmune), потерю гасит documents/actor.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { SANITY_RECOVERY_TALENTS, isDreadnought, pilotUuidOf } from "../rules/dreadnought.mjs";

const NS = "warhammer-dbc";
export const ENDURANCE_TRACK = "enduranceTrack";
export const ENDURANCE_IMMUNE = "enduranceImmune";
export const ENDURANCE_HITS = 3;

const TALENT = SANITY_RECOVERY_TALENTS.find(t => t.key === "endurance");
export const hasEndurance = actor => [...(actor?.items ?? [])].some(i => i?.type === "talent" && TALENT.match.test(i.name));
const sanityOf = actor => Number(actor?.system?.sanity?.value) || 0;

export const enduranceHits = actor => Number(actor?.getFlag?.(NS, ENDURANCE_TRACK)?.hits) || 0;
export const enduranceReady = actor => enduranceHits(actor) >= ENDURANCE_HITS;

/** Пилот с Талантом: сам актор или пилот этого Дредноута. */
async function endurancePilot(actor) {
  let pilot = actor;
  if (isDreadnought(actor)) {
    const uuid = pilotUuidOf(actor);
    pilot = uuid ? await fromUuid(uuid).catch(() => null) : null;
  }
  pilot = pilot?.actor ?? pilot;
  return hasEndurance(pilot) ? pilot : null;
}

/** Непоглощённый урон по Дредноуту или пилоту: +1 к счётчику. */
export async function countEnduranceHit(actor) {
  if (!globalThis.game?.combat?.started) return;
  const pilot = await endurancePilot(actor);
  if (!pilot?.isOwner) return;
  const track = pilot.getFlag(NS, ENDURANCE_TRACK) ?? {};
  await pilot.setFlag(NS, ENDURANCE_TRACK, { hits: (Number(track.hits) || 0) + 1, sanityAt: track.sanityAt ?? sanityOf(pilot) });
}

/** Конец Хода пилота (или его Дредноута): счётчик заново, Здравомыслие запомнено, иммунитет убывает. */
export async function enduranceTurnEnd(actor) {
  const pilot = await endurancePilot(actor);
  if (!pilot) return;
  await pilot.setFlag(NS, ENDURANCE_TRACK, { hits: 0, sanityAt: sanityOf(pilot) });
  const left = Number(pilot.getFlag(NS, ENDURANCE_IMMUNE)) || 0;
  if (left > 1) await pilot.setFlag(NS, ENDURANCE_IMMUNE, left - 1);
  else if (left) await pilot.unsetFlag(NS, ENDURANCE_IMMUNE);
}

/** Конец боя: ни счётчик, ни иммунитет бой не переживают. */
export async function clearEndurance(combat) {
  for (const c of combat?.combatants ?? []) {
    const pilot = await endurancePilot(c?.actor);
    if (!pilot?.isOwner) continue;
    if (pilot.getFlag(NS, ENDURANCE_TRACK) !== undefined) await pilot.unsetFlag(NS, ENDURANCE_TRACK);
    if (pilot.getFlag(NS, ENDURANCE_IMMUNE) !== undefined) await pilot.unsetFlag(NS, ENDURANCE_IMMUNE);
  }
}

/** Идёт Ход пилота — его собственный или его Дредноута. */
export function isOwnTurn(pilot, combat = globalThis.game?.combat) {
  const a = combat?.combatant?.actor;
  return !!a && (a.uuid === pilot?.uuid || (isDreadnought(a) && pilotUuidOf(a) === pilot?.uuid));
}

/**
 * Итог кнопки: Здравомыслие после возврата и 2d10, сколько концов Хода держится иммунитет.
 * Потрачено в свой Ход — этот Ход не «следующий», нужно два конца.
 */
export function enduranceOutcome({ current, sanityAt, max, roll, ownTurn = false }) {
  const cur = Number(current) || 0;
  const back = Math.max(cur, Number(sanityAt ?? cur) || 0);
  const value = max != null ? Math.min(max, back + roll) : back + roll;
  return { restored: back - cur, value, turns: ownTurn ? 2 : 1 };
}
