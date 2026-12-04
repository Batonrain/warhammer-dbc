// module/rules/flak.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Flak / Флак: «Удваивает AP против X(Fr) урона, кроме прямых попаданий»
//  (книга, свойства брони). Решение Сергея 29.11 20:16–20:17 (окончательное):
//  прямое попадание = цель успешного теста BS, не уклонившаяся, — без удвоения.
//  Удвоение — у задетых радиусом Blast, кто не был целью попавшего броска
//  (соседи, сместившийся промах) и у уклонившейся цели, оставшейся в радиусе.
//
//  Карточка атаки кладёт на кнопку урона цели броска (data-primary-tokens) и
//  attackId; успешное Уклонение записывает attackId на защищающегося
//  (EVADED_FLAG). Нет данных (старая карточка, рикошет) — не прямое, удвоение
//  как раньше.
// ════════════════════════════════════════════════════════════════════════════

export const EVADED_FLAG = "evadedAttacks";
/** Сколько последних attackId помнить на акторе. */
export const EVADED_KEEP = 20;

/**
 * Прямое ли попадание по этому токену.
 * @param {{tokenUuid:string, actorUuid?:string, primaryTokens?:string[], attackId?:string, evaded?:string[]}} o
 */
export function flakDirectHit({ tokenUuid = "", actorUuid = "", primaryTokens = [], attackId = "", evaded = [] } = {}) {
  const list = (primaryTokens ?? []).filter(Boolean);
  if (!list.length) return false;
  if (!list.includes(tokenUuid) && !(actorUuid && list.includes(actorUuid))) return false;
  return !(attackId && Array.isArray(evaded) && evaded.includes(attackId));
}

/** Список attackId, от которых актор уклонился (новый массив, не длиннее EVADED_KEEP). */
export function evadedAfter(current, attackId) {
  const list = (Array.isArray(current) ? current : []).filter(id => id !== attackId);
  if (attackId) list.push(attackId);
  return list.slice(-EVADED_KEEP);
}
