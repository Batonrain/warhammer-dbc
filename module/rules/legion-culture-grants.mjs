// module/rules/legion-culture-grants.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Бесплатное улучшение Характеристики от Культуры Легиона (core-11 п.4):
//  «продвижение Т до +10» у Гвардии Смерти, «до +5» у Апостолов Заражения и
//  Предвестников. Тот же механизм, что кнопка ★ на листе: grantedImp —
//  уровень, за который опыт не платится (sheets/tabs/advance.mjs::charImpCost);
//  improvement поднимается до него, если куплено меньше. Уже выше — не трогаем.
// ════════════════════════════════════════════════════════════════════════════

/** Уровни улучшения по порядку (как CHAR_IMP_STEPS в sheets/tabs/advance.mjs). */
export const CHAR_IMP_STEPS_ORDER = ["none", "simple", "average", "trained", "significant", "expert"];
const step = k => Math.max(0, CHAR_IMP_STEPS_ORDER.indexOf(k || "none"));

/** Патч «выдать улучшение» по charGrant { t: "average" }; {} — нечего менять. */
export function cultureCharGrantPatch(system, charGrant) {
  const patch = {};
  for (const [key, imp] of Object.entries(charGrant || {})) {
    const c = system?.characteristics?.[key];
    if (!c || step(imp) === 0) continue;
    if (step(c.grantedImp) < step(imp)) patch[`system.characteristics.${key}.grantedImp`] = imp;
    if (step(c.improvement) < step(imp)) patch[`system.characteristics.${key}.improvement`] = imp;
  }
  return patch;
}
