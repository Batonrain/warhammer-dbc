// module/rules/damage-reroll.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Переброс броска урона с карточки атаки.
//
//  Боец на Ножах (Knife Fighter, core, Таланты «Разбойник»): «Персонаж может
//  перебрасывать броски на урон от ножей». Бросков столько, сколько попаданий:
//  каждый перебрасывается отдельно и один раз, второй результат остаётся.
//
//  Карточка атаки хранит попадания с уроном (flags.attack.damageHits). Переброс
//  повторяет ту же атаку с тем же d100 (opts.forcedRoll) новой карточкой: у
//  выбранного попадания урон бросается заново, остальные переносятся как были
//  (opts.keptDamage). Номера уже переброшенных — opts.rerolledDamage.
// ═══════════════════════════════════════════════════════════════════════════

import { hasRuleFlag } from "./flags.mjs";
import { isKnifeWeapon } from "./unseen-talents.mjs";

/** Ключ одноразовости карточки (combat/card-once.mjs). */
export const DAMAGE_REROLL_ONCE = "damageRerolled";

/** Может ли актор перебрасывать урон этим оружием: нож и Талант Боец на Ножах. */
export function knifeDamageReroll(actor, item) {
  return isKnifeWeapon(item) && hasRuleFlag(actor, "rogue.core.knifeFighter");
}

/**
 * Попадания карточки, чей урон ещё можно перебросить.
 * @param {object|null} atk flags["warhammer-dbc"].attack карточки
 * @returns {{index:number,total:number,many:boolean}[]}
 */
export function damageRerollHits(atk) {
  const hits = (atk?.damageReroll && Array.isArray(atk.damageHits)) ? atk.damageHits : [];
  const done = new Set(atk?.opts?.rerolledDamage ?? []);
  return hits.map((h, index) => ({ index, total: Number(h?.total) || 0, many: hits.length > 1 }))
    .filter(h => !done.has(h.index));
}

/** Параметры повтора той же атаки с переброшенным уроном попадания index. */
export function damageRerollOpts(atk, index) {
  const hits = atk?.damageHits ?? [];
  return {
    ...(atk?.opts ?? {}), forcedRoll: atk?.rv, skipAmmo: true,
    keptDamage: Object.fromEntries(hits.map((h, i) => [i, h]).filter(([i]) => i !== index)),
    rerolledDamage: [...(atk?.opts?.rerolledDamage ?? []), index]
  };
}
