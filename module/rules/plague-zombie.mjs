// module/rules/plague-zombie.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чумной Зомби (Основная книга, «Болезни», стр. 471): «восстанавливает весь
//  запас Ран и сразу же удваивает их, получает Трейты Unnatural T (+3) и Stuff
//  of Nightmares, но все его Характеристики уменьшаются вдвое (окр. ▲), он не
//  может двигаться быстрее полного движения и теряет все Навыки и Таланты,
//  кроме Талантов владения оружием». Зомби Штамма Фидаэ — «аналогичный…, но он
//  теряет даже оружейные таланты».
//
//  Черты-превращения в паке traits несут возможности (записи Конструктора):
//   zombie.halfChars         — Характеристики вдвое (▲), rules/character.mjs;
//   zombie.noSkills          — Навыки не изучены (−20), rules/character.mjs;
//   zombie.weaponTalentsOnly — Таланты гаснут, кроме оружейных тренировок,
//   zombie.noTalents         — гаснут все (apps/effects.mjs::isItemActive).
//  Читается с предметов актора напрямую (не через hasRuleFlag): isItemActive
//  сам участвует в сборе правил. Чистый модуль.
//
//  Восстание по расписанию (флаг актора diseaseRise) — riseScheduleFor ниже,
//  исполнение — combat/disease-course.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasKey } from "./item-marker.mjs";

export const ZOMBIE_HALF_CHARS = "zombie.halfChars";
export const ZOMBIE_NO_SKILLS = "zombie.noSkills";
export const ZOMBIE_WEAPON_TALENTS = "zombie.weaponTalentsOnly";
export const ZOMBIE_NO_TALENTS = "zombie.noTalents";

const hasTraitKey = (actor, key) => [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasKey(i, key));

export const zombieHalfChars = actor => hasTraitKey(actor, ZOMBIE_HALF_CHARS);
export const zombieNoSkills = actor => hasTraitKey(actor, ZOMBIE_NO_SKILLS);
/** Половина с округлением вверх (▲). */
export const halfUp = v => Math.ceil((Number(v) || 0) / 2);

const WEAPON_TALENT = /weapon\s+training|оружейн\S*\s+тренировк|тренировк\S*\s+\S*\s*оруж/iu;

/** Талант погашен превращением в зомби. */
export function zombieTalentSuppressed(item) {
  if (item?.type !== "talent" || !item.parent) return false;
  if (hasTraitKey(item.parent, ZOMBIE_NO_TALENTS)) return true;
  if (hasTraitKey(item.parent, ZOMBIE_WEAPON_TALENTS)) return !WEAPON_TALENT.test(String(item.name ?? ""));
  return false;
}

/**
 * Расписание восстания: { at, traitId, doubleWounds, source } или null.
 * @param {object} rise riseOnDeath болезни { delayMinutes, traitId, doubleWounds }
 * @param {number} now worldTime смерти
 * @param {{fromKill?: boolean}} [o] убит зомби — «обычно с недостающими Ранами»: Раны не удваиваются
 */
export function riseScheduleFor(rise, now, source = "", { fromKill = false } = {}) {
  if (!rise?.traitId) return null;
  return { at: (Number(now) || 0) + Math.max(0, Number(rise.delayMinutes) || 0) * 60, traitId: String(rise.traitId),
    doubleWounds: !!rise.doubleWounds && !fromKill, source: String(source) };
}
