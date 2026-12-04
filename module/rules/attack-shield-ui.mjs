// module/rules/attack-shield-ui.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Окно атаки, пачка Г п.13 (макет одобрен Сергеем 30.11) — когда показывать:
//   • «Изнутри купола» (стр. 240): «рукопашные атаки с Rng 0, или выстрелы в
//     рукопашной могут по выбору атакующего (если он знает о щите) получить
//     штраф –20 на попадание и бонус +20 на Избегание от них, чтобы атаковать
//     изнутри купола, игнорируя щит»;
//   • «Выпад сквозь Сквозной щит» (там же): «Рукопашные атаки с приемом Выпад
//     могут … –20 на попадание и бонус +20 на Избегание … игнорируя щит»;
//   • «Лицо (−30)» — у цели шлем Open («Нет визора. Избирательные атаки в
//     лицо игнорируют AP», constants/items.mjs).
//  Ключ в данных атаки: shieldBypass = "dome" | "penetrating" | "" (читает Код).
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

export const SHIELD_BYPASS_PENALTY = -20;
export const SHIELD_BYPASS_EVADE_BONUS = 20;
export const FACE_AIM = Object.freeze({ value: "face", label: "Лицо (−30, без AP шлема)", penalty: -30 });

/** Типы активных щитов цели (forcefield, надет и активен). */
export function activeShieldTypes(actor) {
  const out = new Set();
  for (const i of actor?.items ?? []) {
    if (i?.type !== "forcefield") continue;
    const s = i.system ?? {};
    if (!s.equipped || (s.status && s.status !== "active")) continue;
    out.add(s.shieldType || "dome");
  }
  return out;
}

/**
 * Какие галочки обхода щита показать.
 * @param {{targetActor:object, isMelee:boolean, meleeRange:number}} p
 * @returns {{dome:boolean, penetrating:boolean}}
 */
export function shieldBypassOptions({ targetActor, isMelee, meleeRange = 0 }) {
  const types = activeShieldTypes(targetActor);
  return {
    // Рукопашная с Rng 0 или выстрел (в рукопашной — подтверждает игрок галочкой).
    dome: types.has("dome") && (!isMelee || (Number(meleeRange) || 0) <= 0),
    // Только рукопашная: Выпад выбирается Приёмом в этом же окне.
    penetrating: types.has("penetrating") && !!isMelee
  };
}

/** Модификатор попадания от выбранного обхода щита (Выпад — только при выбранном Выпаде). */
export function shieldBypassMod(bypass, maneuverKey) {
  if (bypass === "dome") return SHIELD_BYPASS_PENALTY;
  if (bypass === "penetrating" && maneuverKey === "thrust") return SHIELD_BYPASS_PENALTY;
  return 0;
}

/** Носит ли цель шлем без визора (свойство брони «open»). */
export function targetOpenHelmet(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "armor" && i.system?.equipped
    && (i.system?.properties ?? []).includes("open"));
}

/** +20 к Избеганию цели, если атакующий обходит её щит (стр. 240; читает combat/attack.mjs). */
export function shieldBypassEvadeBonus(bypass) {
  return bypass === "dome" || bypass === "penetrating" ? SHIELD_BYPASS_EVADE_BONUS : 0;
}
