// module/combat/crown-of-sensation.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Венец Чувственности» Насильников (III, Основная книга, «Легионы»; пачка 11,
//  04.12.2026): «Кортикальный Имплант Best.Q… Если персонаж с начала своего Хода
//  подвигался больше, чем на A.b+1 м, или получил непоглощенный урон, он может до
//  конца своего следующего Хода перебрасывать все тесты WS и А».
//  Метка — общая «до конца своего следующего Хода» (rules/until-turn-end.mjs,
//  ключ crownOfSensation); перебросы — правило legion.culture.violators.crown.
// ════════════════════════════════════════════════════════════════════════════

import { UNTIL_TURN_END_FLAG, untilTurnEndAdd, untilTurnEndHeld } from "../rules/until-turn-end.mjs";
import { CROWN_OF_SENSATION_KEY, crownByMove, isViolator } from "../rules/legion-geneseed.mjs";
import { cultureKeyOf } from "../rules/legion-culture.mjs";
import { combatOfCaster } from "../rules/psy-duration.mjs";

const NS = "warhammer-dbc";
const inCombat = (combat, actor) => [...(combat?.combatants ?? [])]
  .some(c => { const a = c.actor; return !!a && (a.uuid ?? a.id) === (actor.uuid ?? actor.id); });
const ownTurnOf = actor => {
  const cur = globalThis.game?.combat?.combatant?.actor;
  return !!actor && !!cur && (cur.uuid ?? cur.id) === (actor.uuid ?? actor.id);
};

/** Патч флагов, включающий Венец (null — не Насильник или уже горит). */
export function crownOfSensationPatch(actor, { ownTurn = false } = {}) {
  if (!actor || !isViolator(actor, cultureKeyOf(actor))) return null;
  const flag = actor.getFlag?.(NS, UNTIL_TURN_END_FLAG) ?? actor.flags?.[NS]?.[UNTIL_TURN_END_FLAG];
  // Уже горит: вне своего Хода — до конца следующего, в свой — уже «2»; повторной правки нет.
  if (untilTurnEndHeld(actor, CROWN_OF_SENSATION_KEY) && (!ownTurn || (Number(flag?.[CROWN_OF_SENSATION_KEY]) || 0) >= 2)) return null;
  return { [`flags.${NS}.${UNTIL_TURN_END_FLAG}`]: untilTurnEndAdd(flag, CROWN_OF_SENSATION_KEY, { ownTurn }) };
}

/** Путь токена за Ход (combat/path-limit.mjs::onMoveToken): дальше A.b+1 м — Венец. */
export async function crownOfSensationOnMove(actor, meters) {
  if (!crownByMove(actor, meters)) return;
  const patch = crownOfSensationPatch(actor, { ownTurn: ownTurnOf(actor) });
  if (!patch) return;
  await actor.update(patch);
  globalThis.ui?.notifications?.info(`${actor.name}: Венец Чувственности — перебросы WS и A до конца следующего Хода.`);
}

/**
 * preUpdateActor: Раны уменьшаются — «получил непоглощённый урон». Метка ложится в
 * то же обновление (без второго update). Возвращает true, если Венец включён.
 */
export function crownOfSensationOnWounds(actor, changes) {
  // Вне боя метку некому снять (снимает конец Хода в бою) — только в бою и у участника.
  const combat = combatOfCaster(actor);
  if (!combat?.started || !inCombat(combat, actor)) return false;
  const w = changes?.system?.wounds ?? {};
  const next = w.value ?? changes?.["system.wounds.value"];
  const nextCrit = w.critical ?? changes?.["system.wounds.critical"];
  const before = Number(actor?.system?.wounds?.value);
  const lostWounds = next !== undefined && Number.isFinite(before) && Number(next) < before;
  // На 0 Ран урон уходит в Критический — это тоже «непоглощённый урон».
  const gotCrit = nextCrit !== undefined && Number(nextCrit) > (Number(actor?.system?.wounds?.critical) || 0);
  if (!lostWounds && !gotCrit) return false;
  const patch = crownOfSensationPatch(actor, { ownTurn: ownTurnOf(actor) });
  if (!patch) return false;
  const value = Object.values(patch)[0];
  changes.flags ??= {};
  changes.flags[NS] = { ...(changes.flags[NS] ?? {}), [UNTIL_TURN_END_FLAG]: value };
  return true;
}
