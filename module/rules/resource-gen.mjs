// module/rules/resource-gen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ресурсы тел системы по Книге Пустоты v4, гл. XV: Наличие, Минеральные и
//  Дополнительные ресурсы, Изобилие, Скрытые залежи, Доход колонии, Истощение.
//  Бросок — dN. Ключи — поля блока resources небесного тела (ore, promethium,
//  adamantium, phlogiston, organics, archeotech, xenotech); Драгоценностей и
//  Радиоактивных веществ в блоке нет — они идут текстом.
// ════════════════════════════════════════════════════════════════════════════

import { defaultDie, tableRow } from "./system-gen.mjs";
import { abundanceLevel } from "./ship-survey.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SMALL = ["lowDensity", "small", "smallDense"], LARGE = ["large", "largeDense"];

/** Сколько Минеральных и Дополнительных ресурсов у тела (Таблица Наличия ресурсов). */
export function resourceCounts(type, size, dN = defaultDie) {
  if (type === "asteroidBelt" || type === "asteroidCluster") return { minerals: dN(5), additional: 0 };
  if (type === "gasGiant" || type === "dustCloud") return { promethium: Math.max(1, dN(5) - 2), minerals: 0, additional: 0 };
  if (type === "station") return { relics: Math.max(0, dN(5) - 1), relicAbundance: "2d10+30", minerals: 0, additional: 0 };
  if (type === "derelict") return { relics: dN(10) + 2, relicAbundance: "2d10+25", minerals: 0, additional: 0 };
  if (!["planet", "moon"].includes(type)) return { minerals: 0, additional: 0 };
  if (SMALL.includes(size)) return { minerals: Math.max(0, dN(5) - 2), additional: Math.max(0, dN(5) - 3) };
  if (LARGE.includes(size)) return { minerals: dN(5), additional: Math.max(0, dN(5) - 2) };
  return { minerals: dN(10), additional: Math.max(0, dN(5) - 1) };
}

const MINERAL = { "Промышленные металлы": "ore", "Прометий": "promethium", "Драгоценности": "gems", "Радиоактивные вещества": "radioactive" };
export const RESOURCE_LABELS = { ore: "Промышленные металлы", promethium: "Прометий", gems: "Драгоценности", radioactive: "Радиоактивные вещества",
  adamantium: "Адамантий", phlogiston: "Флогистон", organics: "Органическое соединение", archeotech: "Склад археотеха", xenotech: "Руины ксеносов" };

/** Таблица Минеральных ресурсов; Экзотические — 1d10: 1–7 Адамантий, 8–10 Флогистон. */
export function rollMineral(dN = defaultDie) {
  const name = tableRow("Таблица Минеральных ресурсов", dN(10))?.cells[0];
  return MINERAL[name] || (dN(10) <= 7 ? "adamantium" : "phlogiston");
}

/** Таблица Дополнительных ресурсов; Органика перебрасывается, если мир не держит жизнь. */
export function rollAdditional(dN = defaultDie, { canLife = false } = {}) {
  for (let guard = 0; guard < 30; guard++) {
    const name = tableRow("Таблица Дополнительных ресурсов", dN(10))?.cells[0] || "";
    if (name.startsWith("Склад")) return "archeotech";
    if (name.startsWith("Руины")) return "xenotech";
    if (name.startsWith("Минералы")) return rollMineral(dN);
    if (name.startsWith("Органическое") && canLife) return "organics";
  }
  return rollMineral(dN);
}

/** Изобилие 1d100 + поправка; Малая масса — минералы не выше Ограниченного (40). */
export function rollAbundance(dN = defaultDie, { mod = 0, cap = 100 } = {}) {
  return clamp(dN(100) + mod, 1, cap);
}

const roll2d10 = (dN, plus) => dN(10) + dN(10) + plus;

/**
 * Ресурсы тела целиком: { list:[{key, abundance, detail?}], hidden:[…] }.
 * size — ключ тела, canLife — мир держит жизнь, abundanceMod — плотная кора +10,
 * bountiful — Богатая система (ещё один минерал у планеты), ruinedEmpire — +1d10 +5 к Руинам и Складам.
 */
export function generateBodyResources({ type, size = "", canLife = false, abundanceMod = 0, bountiful = false, ruinedEmpire = false } = {}, dN = defaultDie) {
  const c = resourceCounts(type, size, dN);
  const list = [];
  const cap = size === "lowDensity" ? 40 : 100;
  const mineral = key => ({ key, abundance: rollAbundance(dN, { mod: abundanceMod, cap }) });
  for (let i = 0; i < (c.promethium || 0); i++) list.push(mineral("promethium"));
  for (let i = 0; i < c.minerals + (bountiful && ["planet", "moon"].includes(type) ? 1 : 0); i++) list.push(mineral(rollMineral(dN)));
  for (let i = 0; i < c.additional; i++) {
    const key = rollAdditional(dN, { canLife });
    list.push({ key, abundance: rollAbundance(dN, { mod: ["archeotech", "xenotech"].includes(key) ? 0 : abundanceMod, cap: ["archeotech", "xenotech", "organics"].includes(key) ? 100 : cap }) });
  }
  for (let i = 0; i < (c.relics || 0); i++)
    list.push({ key: dN(10) <= 5 ? "archeotech" : "xenotech", abundance: roll2d10(dN, type === "station" ? 30 : 25) });
  for (const r of list) {
    if (ruinedEmpire && (r.key === "archeotech" || r.key === "xenotech")) r.abundance += dN(10) + 5;
    if (r.key === "organics") r.detail = tableRow("Таблица Органических соединений", dN(10))?.cells[0];
    if (r.key === "xenotech") r.detail = tableRow("Таблица Руин ксеносов", dN(10))?.cells[0];
  }
  return { list, hidden: hiddenDeposits(type, size, dN) };
}

/** Скрытые залежи: 1d10 (Огромное +2, Маленькое −2), Изобилие 1d100 +10; у астероидов, гигантов, станций и кладбищ нет. */
export function hiddenDeposits(type, size, dN = defaultDie) {
  if (!["planet", "moon"].includes(type)) return [];
  const r = clamp(dN(10) + (size === "vast" ? 2 : SMALL.includes(size) ? -2 : 0), 1, 10);
  const n = { "Нет": 0, "Одна": 1, "Две": 2, "Три": 3 }[tableRow("Таблица Скрытых залежей", r)?.cells[0]] ?? 0;
  return Array.from({ length: n }, () => ({ key: rollMineral(dN), abundance: dN(100) + 10 }));
}

/** Строка ресурса для текста: «Драгоценности — Обширное (52)». */
export const resourceLine = r => `${RESOURCE_LABELS[r.key] || r.key}${r.detail ? ` (${r.detail})` : ""} — ${abundanceLevel(r.abundance)?.label || ""} (${r.abundance})`;

// ── Доход колонии и истощение ──────────────────────────────────────────────
const INCOME = [
  { names: ["Племя", "Вождество", "Колония", "Небольшой отряд", "Горстка"], large: false, cargo: () => 1, requisition: 0 },
  { names: ["Сотни тысяч", "Города-государства", "Форпост", "Налётчики"], large: false, cargo: d => d(5), requisition: 5 },
  { names: ["Миллионы"], large: true, cargo: d => d(10), requisition: 10 },
  { names: ["Миллиарды", "Улей-город", "Локальная империя"], large: true, cargo: d => d(10) + d(10), requisition: 20 }
];

/** Таблица Дохода колонии по численности: {large, cargo, requisition} или null. */
export function colonyIncome(population, dN = defaultDie) {
  const row = INCOME.find(r => r.names.includes(population));
  return row ? { large: row.large, cargo: row.cargo(dN), requisition: row.requisition } : null;
}

/** Таблица Истощения: груз 1d5, месяц небольшой колонии 1d10 +2, большой 3d10 +5; бережный сбор органики −1d10. */
export function depletion(scale, dN = defaultDie, { gentle = false } = {}) {
  const v = scale === "cargo" ? dN(5) : scale === "large" ? dN(10) + dN(10) + dN(10) + 5 : dN(10) + 2;
  return Math.max(0, v - (gentle ? dN(10) : 0));
}
