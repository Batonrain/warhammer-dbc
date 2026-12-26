// module/rules/anomaly-gen.mjs
// Аномалии и события системы по Книге Пустоты v4, гл. XV («Аномалии», «События»).

import { defaultDie, tableRow } from "./system-gen.mjs";

const cell = (title, roll, group) => tableRow(title, roll, group)?.cells[0] ?? "";
export const ANOMALY_CATEGORY = { "Варп": "warp", "Ксено": "xeno", "Археотех": "archeotech", "Физическая": "physical", "Темпоральная": "temporal", "Демоническая": "daemonic" };
const CATEGORY_LABEL = Object.fromEntries(Object.entries(ANOMALY_CATEGORY).map(([l, k]) => [k, l]));

/** Число аномалий: 1–2 нет, 3–6 одна, 7–9 две, 10 три; +1 за Звёздную аномалию или Варп-турбулентность. Немного — одна (+1 на 6+), много — 1d5 +2. */
export function anomalyCount({ mode = "auto", features = [] } = {}, dN = defaultDie) {
  if (mode === "none") return 0;
  if (mode === "few") return 1 + (dN(10) >= 6 ? 1 : 0);
  if (mode === "many") return dN(5) + 2;
  if (typeof mode === "number") return mode;
  const r = dN(10);
  const n = r <= 2 ? 0 : r <= 6 ? 1 : r <= 9 ? 2 : 3;
  return n + (features.includes("stellarAnomaly") || features.includes("warpTurbulence") ? 1 : 0);
}

/** Одна аномалия: зона (1–3 котёл, 4–6 биосфера, 7–10 пределы), категория, признаки (вторая на 7+), слух, суть; у Археотеха — склад 1d100 +20. */
export function rollAnomaly(dN = defaultDie, { category } = {}) {
  const z = dN(10);
  const zone = z <= 3 ? "innerCauldron" : z <= 6 ? "primaryBiosphere" : "outerReaches";
  const cat = category && CATEGORY_LABEL[category] ? category : ANOMALY_CATEGORY[cell("Таблица Аномалий", dN(100))];
  const signs = [cell("Таблица Признаков", dN(10))];
  if (dN(10) >= 7) {
    const s2 = cell("Таблица Признаков", dN(10));
    if (s2 !== signs[0]) signs.push(s2);
  }
  return {
    zone, category: cat, label: CATEGORY_LABEL[cat], signs,
    rumour: cell("Таблица Слухов", dN(10)),
    nature: cell(`Таблица Природы аномалий · ${CATEGORY_LABEL[cat]}`, dN(10)),
    archeotech: cat === "archeotech" ? Math.min(100, dN(100) + 20) : 0
  };
}

export const SYSTEM_EVENTS = { anomaly: "Новая аномалия", colonize: "Заселение", destroy: "Уничтожение цивилизации" };

/** Таблица Событий: 1–4 аномалия, 5–7 заселение, 8–9 уничтожение, 10 — два события (перебрасывая 10). */
export function rollSystemEvents(dN = defaultDie, depth = 0) {
  const r = dN(10);
  if (r === 10) return depth ? rollSystemEvents(dN, depth) : [...rollSystemEvents(dN, 1), ...rollSystemEvents(dN, 1)];
  return [r <= 4 ? "anomaly" : r <= 7 ? "colonize" : "destroy"];
}

/** Возвращение в систему спустя месяц и больше: событие на 8+. */
export function rollReturnEvents(dN = defaultDie) {
  return dN(10) >= 8 ? rollSystemEvents(dN) : [];
}

/** Уничтожение цивилизации: мелкое поселение — развалины; крупное — руины и склад (2d10 +25). */
const SMALL_SETTLEMENTS = ["колония", "племя", "вождество", "горстка", "небольшой отряд", "форпост", "налётчики", "первобытное общество"];
export function destructionOutcome(size, dN = defaultDie) {
  const small = !size || SMALL_SETTLEMENTS.includes(String(size).trim().toLowerCase());
  return small ? { large: false, abundance: 0 } : { large: true, abundance: dN(10) + dN(10) + 25 };
}
