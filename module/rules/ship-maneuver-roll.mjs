// module/rules/ship-maneuver-roll.mjs
// Кнопки бросков Манёвров на листе корабля (Книга Пустоты v4, гл. V «Манёвры»).
// Справочник — constants/ship-combat.mjs SHIP_MANEUVERS: модификатор теста
// берётся из его строки test, чтобы числа жили в одном месте.

const BIG_SHIPS = new Set(["grandCruiser", "battleship"]);
const num = (sign, n) => (sign === "+" ? 1 : -1) * Number(n);

/**
 * Модификатор теста Манёвра: «… + MN −20 (гранд-крейсер и линкор −30)».
 * @returns {{roll:boolean, mod:number, opposed:boolean}} roll=false — Манёвр без теста.
 */
export function maneuverTest(test, shipType = "") {
  const t = String(test || "");
  if (!/MN/.test(t)) return { roll: false, mod: 0, opposed: false };
  const m = t.match(/MN\s*([+\-−])\s*(\d+)/);
  let mod = m ? num(m[1], m[2]) : 0;
  const big = t.match(/линкор\s*([+\-−])\s*(\d+)/);
  if (big && BIG_SHIPS.has(shipType)) mod = num(big[1], big[2]);
  return { roll: true, mod, opposed: /\bvs\b/.test(t) };
}

/** Порог: Operate (Voidship)(I) рулевого + MN корабля + модификатор Манёвра + прочее. */
export function maneuverThreshold(skill, mn, mod, extra = 0) {
  return (Number(skill) || 0) + (Number(mn) || 0) + (Number(mod) || 0) + (Number(extra) || 0);
}

/** Офицер-рулевой: явный рулевой/пилот, иначе Старпом, иначе Капитан. */
export function helmOfficerRank(title) {
  const t = String(title || "");
  if (/рулев|штурвал|пилот|helm/i.test(t)) return 3;
  if (/старпом/i.test(t)) return 2;
  if (/капитан/i.test(t)) return 1;
  return 0;
}
