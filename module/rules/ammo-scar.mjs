// module/rules/ammo-scar.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Шрам» боеприпаса на оружии — Токс Спрэй (стр. 206): «перманентно уменьшает
//  Надежность оружия на 1, даже после зарядки другого топлива».
//
//  Боеприпас несёт system.permReliabilityMod (−1). При ПЕРВОЙ зарядке в оружие
//  на самом оружии остаётся метка flags.warhammer-dbc.ammoScars.<ключ> = −1 —
//  ключ по имени боеприпаса, поэтому повторная зарядка той же смеси не копит
//  штраф (книга: «на 1»), а разряд и смена топлива метку не снимают.
//
//  Алхим-Укрепление (стр. 202): «Оружие игнорирует эффект уменьшения Надежности
//  от Токс Спрэя» — пока мод установлен, метки не читаются (но не стираются:
//  снятый мод возвращает штраф, повреждение-то было).
//
//  Пишет preUpdateItem (warhammer-dbc.mjs) — общая точка для всех путей зарядки
//  (лист, перезарядка, Облитератор); читает combat/attack.mjs в reliabilityScore.
// ════════════════════════════════════════════════════════════════════════════

export const AMMO_SCAR_IGNORE_MODS = ["Alchem Reinforcement"];

/** Ключ метки: английская часть имени боеприпаса, без точек и пробелов. */
export function ammoScarKey(ammo) {
  const name = String(ammo?.name ?? "").split("/")[0].trim().toLowerCase();
  return name.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/**
 * Что дописать оружию при зарядке боеприпаса: { key, value } или null —
 * у боеприпаса нет постоянного штрафа или эта смесь уже оставила метку.
 */
export function ammoScarPatch(weapon, ammo) {
  const v = Math.trunc(Number(ammo?.system?.permReliabilityMod) || 0);
  if (!v) return null;
  const key = ammoScarKey(ammo);
  if (!key) return null;
  const scars = weapon?.flags?.["warhammer-dbc"]?.ammoScars || {};
  if (Object.prototype.hasOwnProperty.call(scars, key)) return null;
  return { key, value: v };
}

/**
 * Сумма меток на оружии. modNames — имена установленных активных модов
 * (getModEffects(...).names): Алхим-Укрепление гасит все метки.
 */
export function ammoScarReliability(weapon, modNames = []) {
  const ignore = (modNames || []).some(n => AMMO_SCAR_IGNORE_MODS.some(m => String(n).toLowerCase().includes(m.toLowerCase())));
  if (ignore) return 0;
  const scars = weapon?.flags?.["warhammer-dbc"]?.ammoScars || {};
  return Object.values(scars).reduce((s, v) => s + (Number(v) || 0), 0);
}
