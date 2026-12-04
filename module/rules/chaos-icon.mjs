// module/rules/chaos-icon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Икона Хаоса (core стр. 261, «Инструменты», мистические).
//  «Демоны, призванные к иконе, получают бонус +30 на тесты Нестабильности в
//  пределах 30м от нее. Икону нужно держать в руке, чтобы ее эффект работал».
//  Возвышенная Икона «считается как Икона Хаоса».
//
//  [допущение] «Призванные к иконе» — любой демон в 30 м от иконы в руке: к
//  какой иконе вызван демон, система не записывает. Вызов к иконе (демоны
//  появляются в 15 м от неё, сосуд — знаменосец) — за ГМом.
// ════════════════════════════════════════════════════════════════════════════

export const CHAOS_ICON_FLAG = "chaosIcon";
export const CHAOS_ICON_RADIUS = 30;
export const CHAOS_ICON_INSTABILITY = 30;

const NS = "warhammer-dbc";

/** Икона Хаоса у актора в руке. */
export function heldChaosIcon(actor) {
  return [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.[CHAOS_ICON_FLAG] && i?.flags?.[NS]?.heldHand) ?? null;
}

/**
 * Бонус к тесту Нестабильности демона. sources — [{ actor, distance }].
 * @returns {{bonus:number, icon:object|null, holder:object|null}}
 */
export function chaosIconInstabilityBonus(sources = []) {
  for (const s of sources) {
    if (!(Number(s?.distance) <= CHAOS_ICON_RADIUS)) continue;
    const icon = heldChaosIcon(s.actor);
    if (icon) return { bonus: CHAOS_ICON_INSTABILITY, icon, holder: s.actor };
  }
  return { bonus: 0, icon: null, holder: null };
}
