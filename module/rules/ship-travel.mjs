// module/rules/ship-travel.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Перемещение внутри системы (Книга Пустоты v4, гл. VIII «Путешествие внутри
//  системы»): пустотные лиги, Таблица Дальности, сутки по HDW, прокладка курса,
//  упреждение, Перегон, загрузка, обнаружение, перехват и преследование.
// ════════════════════════════════════════════════════════════════════════════

/** Зоны системы (деканы Альфа…Дельта). */
export const SYSTEM_ZONES = { cauldron: "Котёл", biosphere: "Биосфера", outerNear: "Ближние Внешние пределы", outerFar: "Дальние Внешние пределы" };
const ZONE_ORDER = ["cauldron", "biosphere", "outerNear", "outerFar"];

/** а.е. → пустотные лиги: 10 × √(а.е.). */
export function auToVl(au) {
  return Math.round(10 * Math.sqrt(Math.max(0, Number(au) || 0)));
}

/** Разница румбов по кругу короткой стороной (0…5). */
export function starPointDiff(a, b) {
  const d = Math.abs(((Number(a) || 1) - (Number(b) || 1)) % 10);
  return Math.min(d, 10 - d);
}

// Таблица Дальности: VL по паре зон и разнице румбов 0…5.
const RANGE_TABLE = {
  "cauldron|cauldron":   [4, 6, 7, 8, 8, 8],
  "biosphere|cauldron":  [9, 10, 11, 11, 12, 12],
  "biosphere|biosphere": [6, 10, 12, 14, 15, 15],
  "cauldron|outerNear":  [19, 20, 20, 21, 21, 21],
  "biosphere|outerNear": [17, 19, 21, 22, 22, 23],
  "outerNear|outerNear": [14, 19, 24, 26, 28, 28],
  "cauldron|outerFar":   [44, 45, 45, 45, 45, 45],
  "biosphere|outerFar":  [43, 44, 45, 45, 46, 46],
  "outerFar|outerNear":  [40, 43, 46, 47, 49, 49],
  "outerFar|outerFar":   [37, 47, 55, 60, 64, 65]
};
// С края системы (точка Мандевиля): по силе звезды, румбы не важны.
const EDGE_TABLE = { inner: { weak: 50, normal: 70, strong: 100 }, far: { weak: 40, normal: 55, strong: 80 } };

/**
 * Путь в VL по Таблице Дальности.
 * @param {string} zoneA, zoneB — ключи SYSTEM_ZONES, либо "edge" (край системы), либо "moon" (луна своей планеты).
 */
export function rangeVl(zoneA, zoneB, diff = 3, { star = "normal" } = {}) {
  if (zoneA === "moon" || zoneB === "moon") return 0.5;
  if (zoneA === "edge" || zoneB === "edge") {
    const other = zoneA === "edge" ? zoneB : zoneA;
    return EDGE_TABLE[other === "outerFar" ? "far" : "inner"][star] ?? EDGE_TABLE.inner.normal;
  }
  const key = [zoneA, zoneB].sort().join("|");
  const row = RANGE_TABLE[key];
  if (!row) return 0;
  return row[Math.max(0, Math.min(5, Math.round(Number(diff) || 0)))];
}

/** Сутки пути: VL ÷ HDW (окр. ▲), не меньше суток; путь до луны — в часах. */
export function travelDays(vl, hdw) {
  const h = Math.max(1, Number(hdw) || 0);
  const v = Number(vl) || 0;
  if (v < 1) return { days: 0, hours: Math.ceil((v / h) * 24) };
  return { days: Math.max(1, Math.ceil(v / h)), hours: 0 };
}

/** Таблица Загрузки: правка HDW по занятому трюму. */
export function hdwLoadMod(lcUsed, lcMax) {
  const used = Number(lcUsed) || 0, max = Number(lcMax) || 0;
  if (max <= 0) return 0;
  if (used > max) return -2;
  if (used > max * 0.75) return -1;
  if (used <= max * 0.25) return 1;
  return 0;
}

/** Прокладка курса (путь > 3 суток): −1 сутки за 2 Успеха, не больше ¼ (окр. ▼); 3+ Провала — +1 сутки. */
export function plottedCourseDays(days, { success, degrees }) {
  const d = Number(days) || 0;
  if (d <= 3) return d;
  if (success) return d - Math.min(Math.floor(d / 4), Math.floor((Number(degrees) || 0) / 2));
  return (Number(degrees) || 0) >= 3 ? d + 1 : d;
}

/** Таблица Движения миров: суток на румб. */
export const WORLD_MOTION_DAYS = { cauldron: 7, biosphere: 41, outerNear: 290, outerFar: Infinity };

/** Курс на упреждение: модификатор Navigation (Stellar) по сдвигу цели за время пути. */
export function leadCourseMod(days, targetZone) {
  const per = WORLD_MOTION_DAYS[targetZone] ?? Infinity;
  const shift = Math.floor((Number(days) || 0) / per);
  return { shift, mod: shift < 1 ? 10 : shift === 1 ? 0 : -10 };
}

/** Перегон: Tech-Use(I) −20. Успех — HDW +1 и +1 за каждые 2 Успеха, не больше ½ HDW (окр. ▼). */
export function hardTransitBonus(hdw, { success, degrees }) {
  if (!success) return { bonus: 0, engineFailure: (Number(degrees) || 0) >= 3 };
  return { bonus: Math.min(Math.floor((Number(hdw) || 0) / 2), 1 + Math.floor((Number(degrees) || 0) / 2)), engineFailure: false };
}

/** Плазма на перелёт: 1 тун за VL (1,5 на Перегоне), тяжёлые корпуса — вдвое. */
export function travelPlasma(vl, { hardTransit = false, heavy = false } = {}) {
  return (Number(vl) || 0) * (hardTransit ? 1.5 : 1) * (heavy ? 2 : 1);
}

const HEAVY_HULLS = new Set(["battlecruiser", "grandCruiser", "battleship"]);
export const isHeavyHull = shipType => HEAVY_HULLS.has(shipType);

/** Встречи в пути: бросков 1d10 за каждые полные 5 суток; на 10 (9–10 в опасных местах). */
export function encounterRolls(days, hazardous = false) {
  const n = Math.floor((Number(days) || 0) / 5);
  return { rolls: n || (hazardous ? 1 : 0), triggerAt: hazardous ? 9 : 10 };
}

/** Тихий ход по инерции: сутки ×1,5 (окр. ▲). */
export const silentTravelDays = days => Math.ceil((Number(days) || 0) * 1.5);

/** Модификатор Scrutiny(P) + DT к обнаружению корабля на Крейсерском Ходу; null — не виден. */
export function detectionMod({ zoneA, zoneB, diff = 0, nozzle = false, cover = false, behindBody = false } = {}) {
  if (behindBody) return null;
  const zd = Math.abs(ZONE_ORDER.indexOf(zoneA) - ZONE_ORDER.indexOf(zoneB));
  const pd = Number(diff) || 0;
  return (zd === 0 ? 0 : zd === 1 ? -10 : -20) + (pd <= 1 ? 0 : pd <= 3 ? -10 : -20) + (nozzle ? 20 : 0) + (cover ? -20 : 0);
}

/** Выравнивание курса: +10 за каждые 2 полных очка разницы HDW тому, у кого HDW выше. */
export function alignCourseBonus(myHdw, otherHdw) {
  const d = (Number(myHdw) || 0) - (Number(otherHdw) || 0);
  return d > 0 ? Math.floor(d / 2) * 10 : 0;
}

/** Преследование: сколько Успехов нужно персонажам. */
export function pursuitSuccessesNeeded(fleeingHull, { pcsFleeing = false, phenomena = false, hdwDiff = 1 } = {}) {
  const base = fleeingHull === "raider" ? 7 : (fleeingHull === "lightCruiser" || fleeingHull === "frigate") ? 5 : 3;
  const over = Math.max(0, Math.abs(Number(hdwDiff) || 0) - 1);
  return Math.max(1, base + (pcsFleeing ? 2 + over : -over) + (phenomena ? 1 : 0));
}

/** Вокс-задержка по пути в VL (ближайшая строка таблицы). */
const VOX_TABLE = [[10, "минуты"], [20, "полчаса"], [30, "1 час"], [45, "3 часа"], [60, "5 часов"], [70, "7 часов"], [100, "14 часов"]];
export function voxDelay(vl) {
  const v = Number(vl) || 0;
  return VOX_TABLE.reduce((best, r) => (Math.abs(r[0] - v) < Math.abs(best[0] - v) ? r : best))[1];
}

/** Сутки в опасной зоне: весь путь внутри — все; начало или конец — половина (окр. ▲, ≥1); задевает — 1. */
export function dangerZoneDays(days, kind) {
  const d = Number(days) || 0;
  if (kind === "inside") return d;
  if (kind === "endpoint") return Math.max(1, Math.ceil(d / 2));
  return kind === "graze" ? 1 : 0;
}
