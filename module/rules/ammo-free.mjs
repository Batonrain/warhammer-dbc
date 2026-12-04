// module/rules/ammo-free.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Этот выстрел не тратит патрон» — один вопрос, два книжных источника и один признак данных.
//
//  1. Рука Смерти (wdbc-hftn, стр. 46): сросшееся дальнобойное оружие
//     генерирует боеприпасы из метаболизма носителя. Отдельного класса
//     расходуемого ресурса в системе нет вовсе, поэтому магазин просто не
//     расходуется.
//  2. Дар «Рука-Пушка» (wdbc-6tzk, корбук, Элитные архетипы, 400 хр): втянутый
//     в предплечье пистолет или винтовка «больше не тратит стандартные
//     боеприпасы при выстреле». Классы pistol и basic — это и есть «пистолет
//     или винтовка (в т.ч. длинная)» книги (стр. 171). ОДНО оружие, а не
//     любое: какое именно вросло — помечено на нём самом (rules/gun-arm.mjs,
//     wdbc-spsd).
//
//  3. Бесконечный магазин («Боезапас: ∞» в особенностях орудий техники и
//     существ): в паке у такого оружия magazineMax = 0, а ∞ записан только
//     текстом в special. Отличить его от «0 патронов» можно лишь по этой
//     паре: magazineMax 0 + знак ∞ в special.
//
//  4. Демоническое Вооружение (Трейт, rules/daemonic-armament.mjs): призванное
//     оружие «не тратит стандартные боеприпасы» — метка на самом оружии.
//
//  Вынесено из середины расчёта атаки (combat/attack.mjs) отдельной чистой
//  функцией: правило книжное, проверяется без Foundry и уже имеет два
//  источника — третий появится тем же способом, а не третьим `||` в длинной
//  строке посреди броска.
// ════════════════════════════════════════════════════════════════════════════

import { isFusedByHandOfDeath } from "./hand-of-death.mjs";
import { gunArmAppliesTo, GUN_ARM_CLASSES } from "./gun-arm.mjs";
import { isCellDevice } from "./warpsmith.mjs";
import { livingArsenalAmmoFree } from "./obliterator-talents.mjs";
import { isDaemonicArmament } from "./daemonic-armament.mjs";
import { vengeanceLegacyUnstoppable } from "./revenant.mjs";

export { GUN_ARM_CLASSES };

const INFINITE_MARK = /(?<![\p{L}\d])∞/u;

/** Магазин без дна: magazineMax 0 и ∞ в особенностях (не путать с пустым магазином). */
export function hasInfiniteMagazine(item) {
  const sys = item?.system;
  if (!sys || (Number(sys.magazineMax) || 0) > 0) return false;
  return INFINITE_MARK.test(String(sys.special ?? ""));
}

/**
 * Тратит ли этот выстрел патроны из магазина.
 *
 * @param {object} item  оружие
 * @param {object} actor стрелок (нужен только для возможностей)
 * @returns {boolean} true — магазин не расходуется
 */
export function ammoIsFree(item, actor) {
  if (isFusedByHandOfDeath(item)) return true;
  if (isCellDevice(item)) return true;
  if (hasInfiniteMagazine(item)) return true;
  // Демоническое Вооружение: «Это оружие не тратит стандартные боеприпасы».
  if (isDaemonicArmament(item)) return true;
  // Демоническое оружие (стр. 429, core-8 п.3.5): «Не тратит стандартные боеприпасы на стрельбу».
  if (item?.system?.daemonWeapon?.bound) return true;
  // Без актора спрашивать возможность не у кого: Дар — свойство стрелка, а не
  // предмета (оружие в компендиуме или в боковой панели ничьё).
  if (!actor) return false;
  // Стадия 5 Ревенанта: Оружие Отмщения-Наследие не тратит боеприпасы.
  if (vengeanceLegacyUnstoppable(actor, item)) return true;
  // Живой Арсенал (Облитератор): неограниченный стандартный боеприпас ассимилированного оружия.
  if (livingArsenalAmmoFree(actor, item)) return true;
  // Дар действует на ОДНО вросшее оружие, а не на любой пистолет в рюкзаке
  // (wdbc-spsd) — какое именно, помечено на самом оружии, см. rules/gun-arm.mjs.
  return gunArmAppliesTo(item, actor);
}
