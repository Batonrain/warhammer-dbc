// module/rules/hard-armour.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Противник в жёсткой броне» (597-r2): цель носит надетую броню со свойством
//  Hard/«Жёсткая» (constants/items.mjs::ARMOR_PROPERTIES.hard). Читатели:
//  модификация «Пернатое/Шипованное» (core стр. 222: «+5 на попадание
//  профилями булавы/молота/кистеня по противникам в жёсткой броне») — поле
//  мода effects.vsHardArmourAttackMod, строка окна атаки (sheets/attack/mods.mjs).
//  Мод ставится только на булаву/молот/кистень (modGroup bludgeon), поэтому
//  проверка профиля не нужна.
// ════════════════════════════════════════════════════════════════════════════

/** Носит ли актор надетую Жёсткую броню (на любой части тела). */
export function wearsHardArmour(actor) {
  return [...(actor?.items ?? [])].some(i =>
    i?.type === "armor" && i.system?.equipped && (i.system?.properties ?? []).includes("hard"));
}

/** Сумма «+N по жёсткой броне» установленных модификаций оружия. */
export function vsHardArmourAttackMod(mods) {
  return (mods ?? []).reduce((n, m) => n + (Number(m?.system?.effects?.vsHardArmourAttackMod) || 0), 0);
}
