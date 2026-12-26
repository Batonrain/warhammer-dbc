// module/rules/ship-ammo.mjs
// ════════════════════════════════════════════════════════════════════════════
//  КРЮЙТ-КАМЕРЫ орудийных узлов (Книга Пустоты v4: гл. I «Характеристики»,
//  гл. V «Атаки», гл. VIII «Боезапас»). Чистые функции без Foundry.
//
//  Ёмкость: макробатарея (снарядная, энергетическая, плазменная, ракетная,
//  экзотическая, Кинетический лэнс) — S × 15 зарядов; торпедный аппарат и нова-орудие — по узлу (нова — 20, если узел
//  не говорит иного); лэнсы, ангары и орудия от двигателя (noAmmo) — не тратят.
//  Deep Gun Room (X) корабля: макробатарее + S × X, торпедам и нове + X.
//  Расход (каждый выстрел, торпеда, боеголовка — 1 заряд) подключается к листу
//  корабля вместе с показом остатка — нужен макет UI.
// ════════════════════════════════════════════════════════════════════════════

export const NOVA_GUN_ROOM = 20;

/**
 * Ёмкость крюйт-камеры узла; 0 — узел боезапаса не тратит.
 * @param {object} weapon  system.weapon узла (с учётом качества)
 * @param {number} deepGunRoom  рейтинг Deep Gun Room корабля (0 — нет)
 */
export function gunRoomMax(weapon, deepGunRoom = 0) {
  const w = weapon ?? {};
  const x = Number(deepGunRoom) || 0;
  switch (w.wType || "macrobattery") {
    case "lance": case "bay": case "other": return 0;
    case "torpedo": return (Number(w.gr) || 0) + x;
    case "nova":    return (Number(w.gr) || NOVA_GUN_ROOM) + x;
    default: {
      if (w.noAmmo) return 0;
      const s = Number(w.strength) || 0;
      return s * 15 + s * x;
    }
  }
}


/**
 * Рейтинг Deep Gun Room корабля — сумма X по Свойствам Корпуса и узлов.
 * @param {Array<Array<{key:string, rating:*}>>} propLists  shipProps каждого предмета
 */
export function deepGunRoomOf(propLists) {
  return (propLists ?? []).flat().filter(p => p?.key === "deepGunRoom")
    .reduce((a, p) => a + (Number(p.rating) || 0), 0);
}

/**
 * Состояние крюйт-камеры узла на листе. Торпедные аппараты ведут боезапас
 * предметами-торпедами (quantity) — здесь не учитываются, чтобы не считать
 * одни торпеды дважды. spent — израсходовано с последнего пополнения.
 */
export function gunRoomState(weapon, deepGunRoom = 0) {
  const w = weapon ?? {};
  const max = (w.wType || "macrobattery") === "torpedo" ? 0 : gunRoomMax(w, deepGunRoom);
  if (!max) return { tracked: false, max: 0, left: 0, spent: 0, empty: false };
  const spent = Math.min(max, Math.max(0, Number(w.spent) || 0));
  return { tracked: true, max, spent, left: max - spent, empty: spent >= max };
}

/**
 * Сколько зарядов уходит на один выстрел узла: нова — 1 боеголовка,
 * макробатарея — по заряду на ствол залпа (не больше S и не больше остатка).
 * @param {number} salvo  стволов в залпе (0 — полный, S)
 */
export function salvoCost(weapon, left, salvo = 0) {
  const w = weapon ?? {};
  if ((w.wType || "macrobattery") === "nova") return Math.min(1, left);
  const s = Number(w.strength) || 1;
  return Math.max(0, Math.min(salvo > 0 ? salvo : s, s, left));
}
