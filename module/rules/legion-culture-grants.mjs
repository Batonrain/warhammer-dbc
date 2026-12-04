// module/rules/legion-culture-grants.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Бесплатное улучшение Характеристики от Культуры Легиона (core-11 п.4):
//  «продвижение Т до +10» у Гвардии Смерти, «до +5» у Апостолов Заражения и
//  Предвестников. Тот же механизм, что кнопка ★ на листе: grantedImp —
//  уровень, за который опыт не платится (sheets/tabs/advance.mjs::charImpCost);
//  improvement поднимается до него, если куплено меньше. Уже выше — не трогаем.
//
//  Что выдала Культура, запоминается на акторе (flags.warhammer-dbc.
//  cultureCharGrant = { t: { imp, prevImp, prevGranted } }) — повторный
//  «Применить Легион» с другой Культурой возвращает прежнее (ревью core-11, В4).
//  Цену после смены уровня пересчитывает вызывающий (apps/races.mjs).
// ════════════════════════════════════════════════════════════════════════════

/** Уровни улучшения по порядку (как CHAR_IMP_STEPS в sheets/tabs/advance.mjs). */
export const CHAR_IMP_STEPS_ORDER = ["none", "simple", "average", "trained", "significant", "expert"];
const step = k => Math.max(0, CHAR_IMP_STEPS_ORDER.indexOf(k || "none"));
export const CULTURE_CHAR_GRANT_FLAG = "cultureCharGrant";

/**
 * Патч «выдать улучшение по Культуре» с откатом прежней выдачи.
 * @param {object} system system актора
 * @param {object|null} charGrant новая выдача { t: "average" }
 * @param {object} [prev] прежняя запись флага (что выдала прошлая Культура)
 * @returns {{patch: object, record: object, keys: string[]}} keys — у каких
 *   Характеристик сменился уровень (им пересчитать цену)
 */
export function cultureCharGrantPatch(system, charGrant, prev = {}) {
  const patch = {};
  const record = {};
  const keys = new Set();
  const grant = charGrant || {};
  // Значения ПОСЛЕ отката — с ними сверяется новая выдача (QA прогон 27: смена
  // Гвардии Смерти «average» на Апостолов «simple» сравнивала со старым
  // «average», патч не ставил «simple», и откат оставлял «none»).
  const eff = {};
  const cur = key => eff[key] ?? { grantedImp: system?.characteristics?.[key]?.grantedImp, improvement: system?.characteristics?.[key]?.improvement };
  // Откат того, что выдала прежняя Культура и чего новая не выдаёт (или выдаёт меньше).
  for (const [key, was] of Object.entries(prev || {})) {
    const c = system?.characteristics?.[key];
    if (!c || !was) continue;
    if (step(grant[key]) >= step(was.imp)) continue;
    const e = { ...cur(key) };
    if (c.grantedImp === was.imp) { e.grantedImp = was.prevGranted || "none"; patch[`system.characteristics.${key}.grantedImp`] = e.grantedImp; keys.add(key); }
    if (c.improvement === was.imp) { e.improvement = was.prevImp || "none"; patch[`system.characteristics.${key}.improvement`] = e.improvement; keys.add(key); }
    eff[key] = e;
  }
  for (const [key, imp] of Object.entries(grant)) {
    const c = system?.characteristics?.[key];
    if (!c || step(imp) === 0) continue;
    const old = prev?.[key];
    const e = cur(key);
    record[key] = { imp, prevImp: old?.prevImp ?? c.improvement ?? "none", prevGranted: old?.prevGranted ?? c.grantedImp ?? "none" };
    if (step(e.grantedImp) < step(imp)) { patch[`system.characteristics.${key}.grantedImp`] = imp; keys.add(key); }
    if (step(e.improvement) < step(imp)) { patch[`system.characteristics.${key}.improvement`] = imp; keys.add(key); }
  }
  return { patch, record, keys: [...keys] };
}
