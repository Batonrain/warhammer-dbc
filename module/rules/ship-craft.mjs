// module/rules/ship-craft.mjs
// Эскадрильи малых судов (Книга Пустоты v4, гл. V «Правила», «Потери», «Запуск бомбардировщиков»).

/**
 * Бонус крыла однотипных эскадрилий к тесту атаки: +5 за каждую дополнительную;
 * у эскадрилий половинной силы — +5 за каждые две дополнительные.
 */
export function wingBonus(squadrons, halfStrength = false) {
  const extra = Math.max(0, (Number(squadrons) || 1) - 1);
  return (halfStrength ? Math.floor(extra / 2) : extra) * 5;
}

/** Бомбардировщики: Command(F) + SR −10×TR цели. */
export function bomberTurretPenalty(turretRating) {
  return -10 * Math.max(0, Number(turretRating) || 0) || 0;   // без «−0»
}

/** Детальный учёт потерь: за потерянную эскадрилью 1d10 − ⌊SR/2⌋ сбитых машин (0…размер). */
export function craftLostDetailed(d10, sr, size) {
  return Math.max(0, Math.min(Number(size) || 0, (Number(d10) || 0) - Math.floor((Number(sr) || 0) / 2)));
}
