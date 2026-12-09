// module/rules/twin-linked.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Спаренное (Twin-Linked, стр. 170), второй абзац: «При стрельбе с расстояния
//  в Упор и ближе по: Оглушенной или Беспомощной цели, по технике, которая в
//  свой предыдущий Ход не совершала движений, или по зданиям, обе атаки
//  наносят попадания как две отдельные полноценные атаки».
//
//  Обычный залп — лучший бросок и +1 попадание при двух успехах
//  (combat/attack-outcome.mjs::hitCount). Здесь — когда залп вместо этого
//  складывает попадания обоих бросков, каждое по своим Успехам.
//
//  «Не двигалась в предыдущий Ход» — флаг movedThisTurn
//  (combat/movement-actions.mjs): он снимается в начале собственного Хода
//  актора, поэтому в чужой Ход говорит именно о его последнем Ходе.
//  Здания актором не бывают — их система не различает (ГМ).
// ════════════════════════════════════════════════════════════════════════════

/**
 * @param {object} p
 * @param {boolean} p.pointBlank  выстрел в Упор (или ближе — стрельба в рукопашной)
 * @param {object|null} p.target  актор цели
 */
export function twinSeparateApplies({ pointBlank = false, meleeShot = false, target = null } = {}) {
  if (!(pointBlank || meleeShot) || !target) return false;
  const c = target.system?.conditions ?? {};
  if (c.stunned || c.helpless) return true;
  if (target.type === "vehicle") return !target.getFlag?.("warhammer-dbc", "movedThisTurn");
  return false;
}
