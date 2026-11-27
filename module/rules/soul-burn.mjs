// module/rules/soul-burn.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Выжигание Души (книга стр. 289): «Псайкер может проводить Выжигание Души
//  каждым оружием не более 1 раза в Раунд (не Ход!)» (core-5 п.1). Метка на
//  акторе: { tag: "<бой>:<Раунд>", weapons: [id оружия] } — тот же приём, что
//  у Оккультного Клинка (combat/kenetai-state.mjs). Вне боя (tag null)
//  ограничения нет. Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

export const SOUL_BURN_WEAPONS_FLAG = "soulBurnWeapons";

/** Было ли уже Выжигание этим оружием в этом Раунде. */
export function soulBurnUsedThisRound(state, tag, weaponId) {
  if (!tag || !state || state.tag !== tag) return false;
  return (state.weapons ?? []).includes(String(weaponId || "?"));
}

/** Новая метка после Выжигания оружием weaponId в Раунде tag (не мутирует). */
export function markSoulBurn(state, tag, weaponId) {
  const weapons = state?.tag === tag ? [...(state.weapons ?? [])] : [];
  weapons.push(String(weaponId || "?"));
  return { tag, weapons };
}
