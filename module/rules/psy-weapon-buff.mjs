// module/rules/psy-weapon-buff.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Числа усиления оружия от поддерживаемой психосилы (effects.weaponBuff),
//  зависящие от эPR каста: Молоторукий (стр. 334) — безоружные «+PR Dmg,
//  +½PR (окр.▲) Pen, уменьшают AP пробитой брони на ½PR (как Corrosive)»;
//  Гефест — «+1d10 Dmg, +PR Pen». Значение — число или строка «PR», «½PR»,
//  «2×PR»; ½ округляется вверх, как пишет книга. Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

/** Число по эPR каста. */
export function buffValue(v, epr) {
  if (typeof v === "number") return v;
  const s = String(v ?? "").trim().replace(/\s+/g, "");
  if (!s) return 0;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const pr = Math.max(0, Number(epr) || 0);
  const m = s.match(/^(½|1\/2)?(?:(\d+)[×x*])?PR$/i);
  if (!m) return 0;
  const k = Number(m[2] || 1) * pr;
  return m[1] ? Math.ceil(k / 2) : k;
}

/** Относится ли усиление к этому оружию по scope «unarmed» (безоружная/интегральная атака). */
export function isUnarmedBuffTarget(weapon) {
  return !!weapon?.flags?.["warhammer-dbc"]?.integralAttack || !!weapon?.getFlag?.("warhammer-dbc", "integralAttack");
}
