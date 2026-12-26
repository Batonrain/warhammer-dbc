// module/rules/ship-phenomena.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Феномены, буксировка и гравитация (Книга Пустоты v4, гл. VIII).
//  Где корабль сейчас — флаг актора warhammer-dbc.shipEnvironment:
//  { phenomenon: "asteroids"|"iceRings"|"nebula"|"", towing: bool }.
// ════════════════════════════════════════════════════════════════════════════

/** Феномены: штраф к авгурам (DT), тесты прохода и последствия Провалов. */
export const PHENOMENA = {
  asteroids: { label: "Астероидное поле", dt: -10, pilotMod: 10, failDamage: "1d5 + 1", note: "Урон за каждый Провал, щиты не спасают." },
  iceRings:  { label: "Ледяное кольцо", dt: -20, pilotMod: 0, navMod: 0, bigHitFails: 3, bigHitDamage: "3d10", navFailDays: 1, note: "3+ Провала пилотирования — 3d10 урона, щиты не спасают; Провал навигации — день задержки." },
  nebula:    { label: "Туманность", dt: -30, navMod: -10, navFailDaysEach: 1, silentRun: 30, rangeCap: "3d10", note: "Каждый Провал навигации — лишний день; дальность стрельбы в начале боя — 3d10 ПЕ; Тихий ход +30." }
};
/** Гравитационный прилив: заметить DT −20, оседлать MN +0 (−1 день за Успех), иначе 1d5 HI и вырываться MN −20. */
export const GRAV_TIDE = { spotMod: -20, rideMod: 0, escapeMod: -20, damage: "1d5" };

/** Модификаторы корабля от окружения: DT, MN и бонус Тихого хода. */
export function environmentMods(env) {
  const ph = PHENOMENA[env?.phenomenon] || null;
  return { dt: ph?.dt ?? 0, mn: env?.towing ? -30 : 0, silentRun: ph?.silentRun ?? 0 };
}

/**
 * Итог прохода через феномен по тестам рулевого и навигатора.
 * @returns {{damageDice: string|null, delayDays: number}}
 */
export function crossPhenomenon(key, { pilot = null, nav = null } = {}) {
  const ph = PHENOMENA[key];
  if (!ph) return { damageDice: null, delayDays: 0 };
  let damageDice = null, delayDays = 0;
  if (key === "asteroids" && pilot && !pilot.success) {
    const n = Math.max(1, pilot.degrees);
    damageDice = `${n}d5 + ${n}`;
  }
  if (key === "iceRings") {
    if (pilot && !pilot.success && pilot.degrees >= ph.bigHitFails) damageDice = ph.bigHitDamage;
    if (nav && !nav.success) delayDays = ph.navFailDays;
  }
  if (key === "nebula" && nav && !nav.success) delayDays = Math.max(1, nav.degrees) * ph.navFailDaysEach;
  return { damageDice, delayDays };
}

/** Буксировка: стыковка MN −20 (Провал — по 1d5 HI обоим), закрепление 1d10 СР и снятие 1d5 СР (−1 за Успех, минимум 1). */
export const TOWING = { dockMod: -20, dockFailDamage: "1d5", secureDie: "1d10", releaseDie: "1d5", maneuverable: -30 };
export const towingRounds = (roll, successes = 0) => Math.max(1, (Number(roll) || 0) - Math.max(0, Number(successes) || 0));

/** Гравитация мира для персонажей (гл. VIII «Гравитация»). */
export const PLANET_GRAVITY = {
  low:  { label: "Низкая", abInitSpd: 2, sbTbCarry: 4, sbThrow: 2, jump: 2 },
  high: { label: "Высокая", abInitSpd: -2, sbTbCarry: -4, sbThrow: -2, jump: 0.5 }
};
