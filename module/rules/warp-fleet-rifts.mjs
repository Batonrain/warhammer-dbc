// module/rules/warp-fleet-rifts.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Прыжок флотилии, прыжки без проводника, варп-разломы и их сдерживание
//  (Книга Пустоты v4, гл. IX).
// ════════════════════════════════════════════════════════════════════════════

/**
 * Модификатор Navigation (Warp) Проводника Прим.
 * @param {object} o
 * @param {number} o.otherShips       — кораблей флотилии кроме своего (−5 за каждый)
 * @param {number[]} o.classSteps     — ступени разницы классов по каждому кораблю (−5 за ступень)
 * @param {number} o.unsyncedDrives   — варп-двигателей иного типа без синхронизации (−10 за каждый)
 * @param {number} o.assistants       — помощников-Проводников (+10 каждый, не больше otherShips)
 */
export function fleetJumpMod({ otherShips = 0, classSteps = [], unsyncedDrives = 0, assistants = 0 } = {}) {
  const n = Math.max(0, Number(otherShips) || 0);
  const steps = (classSteps || []).reduce((s, x) => s + Math.abs(Number(x) || 0), 0);
  return -5 * n - 5 * steps - 10 * Math.max(0, Number(unsyncedDrives) || 0) + 10 * Math.min(n, Math.max(0, Number(assistants) || 0));
}
/** Синхронизация двигателя: Длительное Действие 1 СХ, Tech-Use(I) −10. */
export const DRIVE_SYNC_TEST = -10;

/** Без проводника: знамения невозможны, Маяк не ищут, Navigation −30, длительность ×4, выход +75. */
export const NO_GUIDE = { navMod: -30, durationMult: 4, exitRollMod: 75 };

/** Варп-разлом: 1d10 → состояние зоны. */
export const riftZone = d10 => ((Number(d10) || 0) <= 6 ? "nearMaterium" : "seething");
export const RIFT_ZONES = {
  nearMaterium: { label: "Почти материум", note: "Никаких штрафов на перемещение." },
  seething:     { label: "Бурлящий варп", note: "Бросок силы варп-шторма, 4 и 5 перебрасываются." }
};
/** Астропатия в разломе — как при шторме Силы 3. */
export const RIFT_ASTRO_STORM = 3;
/** Сила шторма в Бурлящем варпе: первое значение 1d5 не выше 3; сдерживание слабит на 1 (не ниже 1). */
export function riftStormStrength(d5rolls, { contained = false } = {}) {
  const s = (d5rolls || []).map(Number).find(x => x >= 1 && x <= 3) ?? 3;
  return contained ? Math.max(1, s - 1) : s;
}

/** Таблица Масштаба разломов. */
export const RIFT_SCALE = [
  { key: "minor", label: "Малый", reach: "Одна система" },
  { key: "wide", label: "Обширный", reach: "1d5 соседних систем, до субсектора" },
  { key: "great", label: "Великий", reach: "Сектор и больше" },
  { key: "galactic", label: "Галактический", reach: "Через всю галактику" }
];
/** Закрытие малого разлома: решающий тест Forbidden Lore (Warp) −30; Провал — система Бурлящий варп на 1d5 лет. */
export const RIFT_CLOSE = { test: "Forbidden Lore (Warp)", mod: -30, failYears: "1d5" };
/** Отрезанная система: шторм Силы 1d5, стихает за 1d5 лет. */
export const RIFT_SEVERED = { strength: "1d5", fadeYears: "1d5" };
/** Запуск сдерживающей технологии: FL (Archeotech/Xenos) −20, некроны −30; Провал — Бурлящий варп на 1d10 дней. */
export const containmentDeviceMod = tech => (tech === "necron" ? -30 : -20);
export const RIFT_CONTAINMENT = {
  faith:    "Разлом не растёт, Бурлящий варп слабее на 1 Силу (не ниже 1).",
  darkAge:  "Один мир под щитом: на нём и на орбите — Почти материум.",
  aeldari:  "Запечатанные врата Паутины; провидцы называют следующую систему под угрозой.",
  drukhari: "Врата запечатаны за плату, её требуют каждые 1d5 лет.",
  necron:   "Бурлящий варп в системе становится Почти материумом; сеть в трёх соседних системах сжимает малый или обширный разлом на систему каждые 1d5 лет."
};
