// module/rules/tech-attack-extras.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Добавки к атаке Техночуда сверх «урон + свойства» (пачка Ж, Люминен, книга
//  стр. 388–389). Данные — флаг чуда flags.warhammer-dbc.techAttack = {
//    evadeMinDeg: true   — «Для успешного Уклонения цель должна потратить не
//                          меньше Успехов, чем техножрец на тесте активации»
//                          (Люминен Всплеск, Сокрушение, Литания Электроманта);
//    secondary: { label, damage, damageType, damageSubtype, penetration,
//                 weaponProps, note } — второй профиль той же активации
//                          (Сокрушение: ударная волна 3d10 X, Blast ½I.b);
//    bolts: { per: "oddDeg", haywirePower, haywireRounds, batteryDrain }
//                        — по молнии за каждый нечётный Успех, у каждой
//                          эффект Haywire на заданной мощности со сроком
//                          (Люминен Осквернение: «Мёртвая Зона» на 1d5−1 Раундов);
//    ignoreArmour: true — попадание игнорирует АР цели (Псалом Разделения);
//    teleportMaxDie: true — строка телепорта на «больший кубик урона» м (Пасть Моравека);
//    corona: { targets: "I.b" } — урон не бросается при активации, а
//                          ложится короной на цели (Литания Электроманта,
//                          combat/electro-corona.mjs)
//  }
//  Чистые функции; читают sheets/tabs/tech.mjs и combat/electro-corona.mjs.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/** Добавки атаки чуда или {}. */
export function techAttackSpec(item) {
  const s = item?.flags?.[NS]?.techAttack;
  return s && typeof s === "object" ? s : {};
}

/** Строка «Уклонение — не меньше N Успехов» или "". */
export function evadeMinDegLine(spec, deg) {
  const n = Math.max(1, Number(deg) || 1);
  return spec?.evadeMinDeg ? `Уклонение от молнии удаётся, только если цель потратит на него не меньше ${n} Успех${n === 1 ? "а" : "ов"} (Успехи активации).` : "";
}

/** Сколько молний: «за каждый нечётный Успех (1, 3, 5…)». */
export function techBoltCount(spec, deg) {
  if (spec?.bolts?.per !== "oddDeg") return 0;
  return Math.ceil(Math.max(0, Number(deg) || 0) / 2);
}

/** Урон чуда бросается не при активации (корона ждёт атакующего). */
export function techDamageDeferred(spec) {
  return !!spec?.corona;
}

/** Сколько целей короны: рейтинг «I.b» — по I.b техножреца, число — как есть. */
export function coronaTargetMax(spec, ib) {
  const t = spec?.corona?.targets;
  if (t === "I.b") return Math.max(0, Number(ib) || 0);
  return Math.max(0, Number(t) || 0);
}

/**
 * Корона ещё держится? entry = { combatId, round, rounds } — наложена в Раунде
 * round боя combatId на rounds Раундов («на Успехи Раундов»). Вне боя (combatId
 * пуст) — пока чудо в Процессах. Другой бой — истекла.
 */
export function coronaAlive(entry, { combatId = "", round = 0 } = {}) {
  if (!entry) return false;
  if (!entry.combatId) return true;
  if (entry.combatId !== combatId) return false;
  return (Number(round) || 0) < (Number(entry.round) || 0) + Math.max(1, Number(entry.rounds) || 1);
}

/** Срабатывает ли корона: рукопашная атака или выстрел в упор. */
export function coronaTriggers({ isMelee = false, pointBlank = false, meleeShot = false } = {}) {
  return !!(isMelee || pointBlank || meleeShot);
}

/**
 * Пасть Моравека: «телепортируются на количество м, до большего кубика урона».
 * Больший результат среди кубиков броска урона (0 — кубиков нет).
 */
export function maxDieOf(roll) {
  let best = 0;
  for (const term of roll?.terms ?? []) for (const r of term?.results ?? [])
    if (r?.active !== false) best = Math.max(best, Number(r?.result) || 0);
  return best;
}

/**
 * Предусловие активации — другое чудо в Процессах (флаг techRequires =
 * { sustainedAny: [имена], label }): Обряд Молчаливого Отречения — «только с
 * Обрядом Ужаса в Процессах», Маглев Колесница — «только с Маглев Просветлением
 * или Маглев Милостью». Возвращает причину отказа или "".
 */
export function techRequiresBlock(actor, item, hasName) {
  const req = item?.flags?.[NS]?.techRequires;
  const names = Array.isArray(req?.sustainedAny) ? req.sustainedAny : [];
  if (!names.length) return "";
  const ok = [...(actor?.items ?? [])].some(i => i?.type === "techPower" && i.system?.sustained
    && names.some(n => hasName(i, n)));
  return ok ? "" : `«${item.name}» активируется только с ${req.label || names.join(" или ")} в Процессах`;
}
