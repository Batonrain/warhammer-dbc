// module/rules/weapon-mod-fumble.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Критический Провал и Power Field от модификаций (справка Аудита «Моды оружия»
//  И-4, core стр. 207):
//    Дополнительная Голова — «Предел Критических Провалов опускается на 2»
//      (мод ставится несколько раз — складывается);
//    Открытый Механизм — Предел ниже на 5 (обычно до 91+), «+1 попадание на всех
//      успешных Быстрых и Молниеносных атаках», «Power Field автоматически
//      уничтожает это оружие без броска, если у него нет Reinforced»;
//    Депульсорные Предохранители — «попадание по себе только на 100, а не на
//      любом Критическом Провале», «−10 атаки по персонажам, что тоже носят
//      депульсорные ремни»;
//    Штормовое Поле — Power Field «до 100% с обычного 75%», «при Критическом
//      Провале на попадание наносит попадание в руку, которой его держат
//      (случайную, если в двух), не получая бонуса к урону от S.b».
//  Чистые функции; агрегат — combat/weapon-mods.mjs::getModEffects.
// ════════════════════════════════════════════════════════════════════════════

/** Порог Критического Провала с модами: failExtra (criticalOutcome) растёт на сдвиг Предела. */
export function fumbleCrit(crit, fx) {
  const shift = Number(fx?.fumbleShift) || 0;
  if (!shift) return crit;
  return { ...(crit ?? {}), failExtra: (Number(crit?.failExtra) || 0) + shift };
}

/** Обычный шанс Power Field уничтожить оружие (стр. 207: 75%). */
export const POWER_FIELD_CHANCE = 75;

/**
 * Шанс (на 1d100 «не выше») уничтожить оружие Power Field: Штормовое Поле на
 * силовом оружии — 100%; Открытый Механизм на втором оружии без Reinforced — 100%.
 * @param {object} fieldFx  моды оружия С полем
 * @param {object} otherFx  моды второго оружия
 * @param {boolean} otherReinforced  у второго оружия есть Reinforced
 */
export function powerFieldChance(fieldFx, otherFx, otherReinforced = false) {
  if (fieldFx?.stormField) return 100;
  if (otherFx?.powerFieldFragile && !otherReinforced) return 100;
  // Хватка Ястреба Good/Best (core стр. 243): «Power Field, которое ломает оружие на 1-40 вместо 1-75».
  if (fieldFx?.falconField) return 40;
  return POWER_FIELD_CHANCE;
}

/**
 * Место попадания Штормового Поля по владельцу: рука, которой держат; в двух
 * руках (или неизвестно) — случайная.
 * @param {string} hand  "left" | "right" | "" (rules/hands.mjs::getHeldHand)
 * @param {number} rv  1d10 для случайной (1–5 — правая, 6–10 — левая)
 */
export function stormFumbleLocation(hand, rv = 1) {
  if (hand === "left") return "Л. Рука";
  if (hand === "right") return "П. Рука";
  return (Number(rv) || 1) <= 5 ? "П. Рука" : "Л. Рука";
}

/**
 * Депульсор: штраф атаки по цели, у которой на оружии стоит такой же мод
 * («тоже носят депульсорные ремни»). Сравнение по имени мода.
 * @param {{name:string, mod:number}[]} vsSameMod  из getModEffects атакующего
 * @param {string[]} targetModNames  имена модов, установленных на оружие цели
 */
export function sameModAttackPenalty(vsSameMod, targetModNames) {
  const have = new Set((targetModNames ?? []).map(n => String(n)));
  return (vsSameMod ?? []).reduce((sum, e) => sum + (have.has(String(e.name)) ? Number(e.mod) || 0 : 0), 0);
}
