// module/rules/rounds-passed.mjs
// Сколько Раундов боя прошло этой правкой боя (updateCombat). Раунд 0 — бой ещё не начался:
// «Начать бой» (0 → 1) не проживает ни одного Раунда (QA 07.12: поле ЭМИ теряло ступень на старте боя).
// Откат Раунда назад — 0.

/** @param {{previous?: {round?: number}}} combat  @param {{round?: number}} changed */
export function roundsPassed(combat, changed) {
  const now = Number(changed?.round);
  const prev = Number(combat?.previous?.round ?? now - 1);
  const n = now - Math.max(1, prev);
  return n > 0 ? n : 0;
}
