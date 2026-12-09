// module/rules/unregenerable.mjs
// Дар Одержимого «Регенерация» (core стр. 131): «Он не может регенерировать урон, нанесённый оружием
// со свойством Sanctified». Сколько такого урона на теле — флаг unregenerable; Регенерация лечит не
// глубже него, а обычное лечение, закрывшее рану, снимает и пометку.

import { manifestedGift } from "./predicates.mjs";

const NS = "warhammer-dbc";
export const UNREGENERABLE_FLAG = "unregenerable";

const missingWounds = actor => {
  const w = actor?.system?.wounds ?? {};
  const max = Number(w.effectiveMax ?? w.max) || 0;
  return Math.max(0, max - (Number(w.value) || 0)) + (Number(w.critical) || 0);
};

/** Сколько урона сейчас не регенерируется (не больше недостающих Ран). */
export function unregenerableNow(actor) {
  return Math.min(Number(actor?.getFlag?.(NS, UNREGENERABLE_FLAG)) || 0, missingWounds(actor));
}

/** Пометить урон Sanctified-оружия, если у цели действует Дар. Звать ДО списания Ран: старая пометка
 * сверяется с тем, что ещё не вылечено. */
export async function markUnregenerable(actor, net, { sanctified = false } = {}) {
  if (!sanctified || !(net > 0) || !manifestedGift(actor, "Регенерация")) return;
  await actor.setFlag(NS, UNREGENERABLE_FLAG, unregenerableNow(actor) + net);
}

/** Сколько из amount вылечит Регенерация Дара: помеченное не лечится. */
export function regenerableAmount(actor, amount, byGift) {
  if (!byGift) return amount;
  return Math.min(amount, Math.max(0, missingWounds(actor) - unregenerableNow(actor)));
}
