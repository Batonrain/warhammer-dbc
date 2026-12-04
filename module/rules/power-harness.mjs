// module/rules/power-harness.mjs
// ════════════════════════════════════════════════════════════════════════
//  СИЛОВАЯ СБРУЯ (корбук, стр. 230; сверка Основной книги, пачка 3).
//
//  «Силовая Сбруя дает персонажу Трейт Unnatural S (4), но только в расчете
//  силы рук – она не увеличивает носимый вес и урон от ударов ногами или
//  головой и не дает дополнительные Успехи на тесты S, что требуют усилия
//  всего тела. Она подключается к мозгу персонажа через MIU и бесполезна без
//  него».
//
//  Поэтому не прибавка к Характеристике (та подняла бы и Ношение), а +X к S.b
//  в рукопашном уроне оружием в руках. Естественное оружие (integralAttack:
//  укус, рога, удар головой) прибавку не получает. Рейтинг — флаг брони
//  armStrengthUnnatural; без импланта MIU сбруя не работает.
// ════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
export const ARM_STRENGTH_FLAG = "armStrengthUnnatural";

function flagOf(item, key) {
  return item?.getFlag?.(NS, key) ?? item?.flags?.[NS]?.[key];
}

/** Есть ли у актора имплант MIU. */
export function hasMiuImplant(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "implant"
    && /Mind Impulse Unit|\bMIU\b|МИУ/i.test(i.name ?? ""));
}

/** Сколько S.b сбруя добавляет рукам: 0 — нет сбруи, нет MIU. */
export function armStrengthBonus(actor) {
  let best = 0;
  for (const i of actor?.items ?? []) {
    if (i?.type !== "armor" || !i.system?.equipped || i.system?.stored) continue;
    best = Math.max(best, Number(flagOf(i, ARM_STRENGTH_FLAG)) || 0);
  }
  return best > 0 && hasMiuImplant(actor) ? best : 0;
}

/** Прибавка к S.b для рукопашной атаки или броска метательного (оружие в руках, не естественное). */
export function armStrengthBonusFor(actor, weapon, { isMelee = false, thrown = false } = {}) {
  if (!(isMelee || thrown) || !weapon || flagOf(weapon, "integralAttack")) return 0;
  return armStrengthBonus(actor);
}
