// module/rules/fear-bonus.mjs
// ════════════════════════════════════════════════════════════════════════════
//  НАДБАВКА К СТРАХУ (core-10 п.9). Мутация Тёмная Душа (таблица мутаций,
//  28–29): «Персонаж получает рейтинг Страха 1 или +1 к его существующему
//  рейтингу Страха до максимума в 4».
//
//  Раньше мутация выдавала Черту «Страх (1)», а рейтинги Страха не
//  складываются (берётся наибольший, rules/character.mjs и эффекты upgrade) —
//  Страх 2 + Тёмная Душа давал 2. Теперь у мутации Возможность
//  DARK_SOUL_FEAR_KEY, а надбавка ложится ПОСЛЕ всех источников Страха —
//  documents/actor.mjs::prepareData, когда финальные эффекты уже применены.
// ════════════════════════════════════════════════════════════════════════════

export const DARK_SOUL_FEAR_KEY = "mutation.darkSoulFear";
export const FEAR_BONUS_MAX = 4;

/** Страх с надбавкой: +bonus к имеющемуся, но не выше 4; выше 4 от других источников — как есть. */
export function fearWithBonus(rating, bonus, max = FEAR_BONUS_MAX) {
  const r = Math.max(0, Number(rating) || 0);
  const b = Math.max(0, Number(bonus) || 0);
  if (!b || r >= max) return r;
  return Math.min(max, r + b);
}

/** Дешёвая предпроверка: есть ли у актора предмет с записью этой Возможности (до полного сбора правил). */
export function itemsCarryCapability(items, key) {
  for (const i of items ?? []) {
    for (const g of i?.flags?.["warhammer-dbc"]?.mechanics ?? [])
      if ((g?.entries ?? []).some(e => e?.kind === "capability" && e.capabilityKey === key)) return true;
  }
  return false;
}
