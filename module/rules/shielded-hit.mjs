// module/rules/shielded-hit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Щит погасил попадание — эффекты свойств этой карточки по этой цели не
//  применяются (3-core-399d): Toxic, Shocking и т.п. «при попадании» требуют
//  самого попадания, а щит аннулирует его целиком («ни урона, ни эффектов»).
//  Итог по карточке живёт в том же flags.warhammer-dbc.lastBreach, что и
//  пробитие (combat/damage.mjs): shielded — было погашенное щитом попадание,
//  landed — хоть одно попадание этой карточки прошло. Чистая логика.
// ════════════════════════════════════════════════════════════════════════════

/** Запись lastBreach после погашенного щитом попадания (сохраняет прежний итог этой карточки). */
export function shieldedBreachRecord(prev, messageId) {
  const same = prev?.messageId === messageId;
  return { ...(same ? prev : {}), messageId, breached: same ? !!prev.breached : false, shielded: true, landed: same ? !!prev.landed : false };
}

/** Все попадания этой карточки по цели погасил щит — эффекты свойств не идут. */
export function allHitsShielded(rec, messageId) {
  return !!messageId && rec?.messageId === messageId && !!rec.shielded && !rec.landed;
}
