// module/rules/world-life.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Живой мир по Книге Пустоты v4, гл. XV (экосистему описывает generateEcosystem в
//  constants/star-system.mjs теми же списками книги): территории, ориентиры,
//  фауна, разумные обитатели и уровень развития. Всё — описание для ГМа:
//  у фауны и обитателей своей механики нет (профили подбирает МИ).
// ════════════════════════════════════════════════════════════════════════════

import { defaultDie, tableRow } from "./system-gen.mjs";

const cell = (title, roll, group, i = 0) => tableRow(title, roll, group)?.cells[i] ?? "";
const LIFE = ["limitedEcosystem", "verdant"];
const WATER = ["liquidWater", "limitedEcosystem", "verdant"];
const SMALL = ["lowDensity", "small", "smallDense"], LARGE = ["large", "largeDense"];
// Таблица Черт территории (столбцы по Базовому ландшафту): [черта, {ландшафт: [от, до]}].
export const TERRITORY_TRAITS = [
  ["Вирулентная", { "Болото": [76, 95] }],
  ["Граница", { "Горный хребет": [1, 25] }],
  ["Застойная", { "Болото": [46, 65] }],
  ["Необычное местоположение", { "Лес": [81, 95], "Горный хребет": [86, 95], "Равнины": [86, 95], "Болото": [66, 75], "Пустошь": [81, 95] }],
  ["Опустошённая", { "Пустошь": [1, 20] }],
  ["Пересечённая земля", { "Равнины": [1, 10] }],
  ["Плодородная", { "Равнины": [46, 70] }],
  ["Пик", { "Горный хребет": [66, 75] }],
  ["Разрушенная", { "Пустошь": [76, 80] }],
  ["Уникальное соединение", { "Лес": [66, 80] }],
  ["Экзотическая природа", { "Лес": [1, 5] }],
  ["Экспансивная", { "Лес": [6, 25], "Горный хребет": [26, 50], "Равнины": [11, 30], "Болото": [1, 10], "Пустошь": [21, 40] }],
  ["Экстремальная температура", { "Лес": [26, 40], "Горный хребет": [51, 65], "Равнины": [31, 45], "Болото": [11, 30], "Пустошь": [41, 70] }],
  ["Эндемик", { "Лес": [41, 65], "Горный хребет": [76, 85], "Равнины": [71, 85], "Болото": [31, 45], "Пустошь": [71, 75] }],
  ["Бросьте дважды", { "Лес": [96, 100], "Горный хребет": [96, 100], "Равнины": [96, 100], "Болото": [96, 100], "Пустошь": [96, 100] }]
];

function rollTrait(land, dN, depth = 0) {
  const r = dN(100);
  const t = TERRITORY_TRAITS.find(([, cols]) => cols[land] && r >= cols[land][0] && r <= cols[land][1])?.[0];
  if (t === "Бросьте дважды") return depth > 3 ? [] : [...rollTrait(land, dN, depth + 1), ...rollTrait(land, dN, depth + 1)];
  return t ? [t] : [];
}

/** Территории живого мира: 1d5 (Маленький −2 мин. 1, Огромный +3, Зелёная +2); у каждой ландшафт и 1d5 −2 (мин. 1) бросков черт. */
export function rollTerritories({ size, habitability } = {}, dN = defaultDie) {
  if (!LIFE.includes(habitability)) return [];
  let n = dN(5) + (SMALL.includes(size) ? -2 : size === "vast" ? 3 : 0) + (habitability === "verdant" ? 2 : 0);
  n = Math.max(1, n);
  return Array.from({ length: n }, () => {
    const land = cell("Таблица Базового ландшафта", dN(10));
    const traits = [];
    for (let i = Math.max(1, dN(5) - 2); i > 0; i--) traits.push(...rollTrait(land, dN));
    return { land, traits: [...new Set(traits)] };
  });
}

/** Исключительный ориентир, подходящий миру. */
function exceptionalLandmark({ isGiant, climate, habitability, atmospherePresence }, dN) {
  if (isGiant) return "Вечный шторм";
  const fits = [];
  if (climate === "cold" || climate === "ice" || habitability === "trappedWater") fits.push("Ледник");
  if (WATER.includes(habitability)) fits.push("Внутреннее море", "Риф", "Водоворот");
  if (atmospherePresence && atmospherePresence !== "none") fits.push("Вечный шторм");
  return fits.length ? fits[dN(fits.length) - 1] : null;
}

/** Ориентиры: Маленький 1d5, Большой 1d5 +2, Огромный 1d5 +3, газовый гигант 1d5 −2 (мин. 1, обычно Вечный шторм). */
export function rollLandmarks(world = {}, dN = defaultDie) {
  const { size, isGiant } = world;
  const n = isGiant ? Math.max(1, dN(5) - 2) : dN(5) + (LARGE.includes(size) ? 2 : size === "vast" ? 3 : 0);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (isGiant) { out.push("Вечный шторм"); continue; }
    for (let guard = 0; guard < 10; guard++) {
      const name = cell("Таблица Ориентиров", dN(100));
      const pick = name.startsWith("Исключительный") ? exceptionalLandmark(world, dN) : name;
      if (pick) { out.push(pick); break; }
    }
  }
  return out;
}

/** Фауна: Ограниченная экосистема — до 6 видов, Зелёная — хотя бы один знаковый; архетип и природа зверя. */
export function rollFauna(habitability, dN = defaultDie) {
  if (!LIFE.includes(habitability)) return [];
  const n = habitability === "verdant" ? dN(3) + 1 : dN(3);
  return Array.from({ length: n }, () => {
    const archetype = cell("Таблица Зверей", dN(10));
    return { archetype, nature: cell(`Таблица Природы зверя · ${archetype}`, dN(10)) };
  });
}

const SPECIES_TABLE = { "Эльдар": "Эльдар", "Люди": "Люди", "Крууты": "Крууты", "Орки": "Орки", "Рак’гол": "Рак’гол", "Другие ксеносы": "Другие ксеносы" };

/**
 * Разумные обитатели: живой мир — на 8+ (коренные), иной — только на 10 (переселенцы).
 * Вид и уровень развития; «*» и «перебросьте на непригодной» перебрасываются на мёртвом мире.
 */
export function rollInhabitants(habitability, dN = defaultDie) {
  const living = LIFE.includes(habitability);
  if (dN(10) < (living ? 8 : 10)) return null;
  const habitable = WATER.includes(habitability);
  for (let guard = 0; guard < 30; guard++) {
    const raw = cell("Таблица Обитателей", dN(10));
    if (!habitable && /перебросьте/.test(raw)) continue;
    const species = Object.keys(SPECIES_TABLE).find(k => raw.startsWith(k));
    for (let g2 = 0; g2 < 30; g2++) {
      const dev = cell(`Таблица Развития · ${species}`, dN(10));
      if (!habitable && dev.endsWith("*")) continue;
      return { species, development: dev.replace(/\*$/, ""), native: living };
    }
  }
  return null;
}

/** Всё описание живого мира одним HTML для заметок. */
export function describeWorldLife(world, dN = defaultDie) {
  const p = (label, text) => (text ? `<p><b>${label}:</b> ${text}</p>` : "");
  const terr = rollTerritories(world, dN).map(t => `${t.land}${t.traits.length ? ` (${t.traits.join(", ")})` : ""}`).join("; ");
  const fauna = rollFauna(world.habitability, dN).map(f => `${f.archetype}${f.nature ? ` — ${f.nature}` : ""}`).join("; ");
  const counts = new Map();
  for (const l of rollLandmarks(world, dN)) counts.set(l, (counts.get(l) || 0) + 1);
  const marks = [...counts].map(([l, n]) => (n > 1 ? `${l} ×${n}` : l)).join(", ");
  return p("Территории", terr) + p("Ориентиры", marks) + p("Фауна", fauna);
}
