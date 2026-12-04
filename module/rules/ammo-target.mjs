// module/rules/ammo-target.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Боеприпасы, чей урон зависит от ЦЕЛИ (справка Аудита «Боеприпасы» п. 2):
//  Псиболт (core стр. 205) и Праведник (стр. 204) — «+½ Cor.b цели (окр. вверх)
//  урона». Флаг targetCorruptionDmg на боеприпасе; прибавка — в конвейере урона
//  (combat/damage.mjs::applyDamageToActor, до Поглощения), где цель известна.
// ════════════════════════════════════════════════════════════════════════════

/** Прибавка урона от Порчи цели: ½ Cor.b, округление вверх (у НПС без Порчи — 0). */
export function targetCorruptionDamage(target) {
  return Math.ceil(Math.max(0, Number(target?.system?.corruptionBonus) || 0) / 2);
}

/** Боеприпас даёт урон от Порчи цели. */
export function hasTargetCorruptionDamage(ammo) {
  return !!ammo?.flags?.["warhammer-dbc"]?.targetCorruptionDmg;
}
