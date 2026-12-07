// module/rules/neverborn-cage.mjs
// Клеть Нерождённых (core стр. 251): три плода-гранаты, каждый держит своего
// демона; брошенный призывает его в Истинной Форме на 1d5+3 Ходов. Плод
// отращивается ритуалом 5 минут — урон в W по Качеству; урон 8+ даёт демону
// этого плода Атаку Одержимостью. Здесь — состояние плодов и числа; кнопки —
// combat/neverborn-cage.mjs.

export const NS = "warhammer-dbc";
export const CAGE_FLAG = "neverbornCage";
export const CAGE_FRUITS = 3;
/** «Если этот урон опускает его W на 8 или больше» — демон плода может провести Атаку Одержимостью. */
export const CAGE_POSSESSION_AT = 8;
const RITUAL_DAMAGE = { poor: "1d10+5", common: "1d10+3", good: "1d5+3", best: "3" };

/** Урон ритуала отращивания по Качеству Клети. */
export const cageRitualDamage = quality => RITUAL_DAMAGE[quality] ?? RITUAL_DAMAGE.common;

/** Плоды Клети: имена заключённых демонов и созрел ли плод (новая Клеть — все три висят). */
export function cageState(item) {
  const f = item?.flags?.[NS]?.[CAGE_FLAG] ?? {};
  const idx = [...Array(CAGE_FRUITS).keys()];
  return { demons: idx.map(i => String(f.demons?.[i] ?? "")), ripe: idx.map(i => f.ripe?.[i] !== false) };
}

/** Номера плодов, которые висят (ripe=true) или сорваны (ripe=false). */
export const cageFruits = (state, ripe = true) => state.ripe.flatMap((r, i) => (r === ripe ? [i] : []));
