// module/rules/psy-touch.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Касание … Псайкер может манифестировать только одно Касание в Раунд»
//  (книга, гл. V, стр. 289; core-6 п.4). Метка на акторе — flags.warhammer-dbc.
//  psyTouchRound = { combatId, round } — пишет sheets/tabs/psychic.mjs::
//  executePsychotest; вне боя ограничения нет (Раундов нет). Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

export const PSY_TOUCH_FLAG = "psyTouchRound";

/** Касание ли сила: тип силы или дополнительный тип «Касание». */
export function isTouchPower(system) {
  const s = system ?? {};
  return s.powerType === "touch" || (s.extraTypes ?? []).some(t => (t?.type ?? t) === "touch");
}

/** Уже было Касание в этом Раунде этого боя. */
export function touchUsedThisRound(mark, combat) {
  return !!(mark && combat?.id && mark.combatId === combat.id && Number(mark.round) === Number(combat.round));
}
