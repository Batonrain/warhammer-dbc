// module/rules/ship-shipyard.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Реквизиция узлов, Обслуживание, постройка кораблей и изготовление узлов
//  (Книга Пустоты v4, гл. VIII «Реквизиция и обслуживание», «Постройка
//  кораблей», «Изготовление узлов», «Предыстория и Характер нового корабля»).
// ════════════════════════════════════════════════════════════════════════════

/** Таблица Реквизиции узлов (вместо модификатора за количество). */
export const NODE_REQUISITION_MODS = { weapon: -30, ethereal: -20, power: -10, structural: 0 };
/** Таблица Качества узлов (и корпуса при покупке корабля). */
export const NODE_QUALITY_MODS = { poor: 10, common: 0, good: -10, best: -20 };

/** Категория узла для Таблицы Реквизиции по его виду (kind). */
export function nodeRequisitionCategory(kind) {
  if (kind === "weapon") return "weapon";
  if (["augur", "astropathic", "occulum"].includes(kind)) return "ethereal";
  if (["drive", "voidShield", "warp"].includes(kind)) return "power";
  // shortcut: ангары лежат среди «supplemental» и идут как структурные; отделить — по Свойству ангара.
  return "structural";
}

/** Установка узла: 2 недели при SP ≤ 0, +1 неделя за каждое SP (с Качеством). */
export const installWeeks = sp => 2 + Math.max(0, Number(sp) || 0);

/** Таблица Обслуживания: модификатор по корпусу. */
export function upkeepHullMod(shipType, spc = 0) {
  return {
    transport: (Number(spc) || 0) < 40 ? 30 : 20, raider: 10, frigate: 0, lightCruiser: -10, cruiser: -10,
    battlecruiser: -20, grandCruiser: -30, battleship: -30
  }[shipType] ?? 0;
}
/** Таблица Обслуживания: модификатор верфи. */
export const UPKEEP_YARD_MODS = { backwater: -10, frontier: 0, civilised: 10, fortress: 20, shipyard: 30 };
/** Узлы Xenotech −20 и Archeotech −10 — один раз, при обоих берётся больший штраф. */
export const upkeepTechMod = ({ xenotech = false, archeotech = false } = {}) => (xenotech ? -20 : archeotech ? -10 : 0);

/** Тест Обслуживания целиком. */
export function upkeepTestMod({ shipType, spc, yard = "civilised", xenotech = false, archeotech = false } = {}) {
  return upkeepHullMod(shipType, spc) + (UPKEEP_YARD_MODS[yard] ?? 0) + upkeepTechMod({ xenotech, archeotech });
}

/** Таблица Редкости постройки: множитель Банка Успехов. */
export function bankRarityMultiplier(r) {
  const v = Number(r) || 0;
  if (v < 0) return 7.5;
  return [10, 12.5, 15, 20, 30, 40][Math.min(5, v)];
}
const QUALITY_BANK = { poor: 0.5, common: 1, good: 2, best: 4 };
/** Таблица Происхождения технологии. */
export const TECH_ORIGIN_MULT = { normal: 1, xenoNative: 1, xenoOther: 1.5, archeotech: 2 };

/** Банк Успехов корпуса: (SPC + SP) × Редкость × Качество × Происхождение; Easy to Repair −5 % за X (≤ 25 %). */
export function hullBuildBank({ spc, sp, rarity, quality = "common", easyToRepair = 0, origin = "normal" } = {}) {
  const base = ((Number(spc) || 0) + (Number(sp) || 0)) * bankRarityMultiplier(rarity);
  const etr = 1 - Math.min(0.25, 0.05 * Math.max(0, Number(easyToRepair) || 0));
  return Math.ceil(base * (QUALITY_BANK[quality] ?? 1) * (TECH_ORIGIN_MULT[origin] ?? 1) * etr);
}

/** Банк Успехов узла: (SPC + SP + 1) × Редкость × Качество × Происхождение + 10 за каждый Провал реквизиции. */
export function nodeBuildBank({ spc, sp, rarity, quality = "common", origin = "normal", failures = 0 } = {}) {
  const base = ((Number(spc) || 0) + (Number(sp) || 0) + 1) * bankRarityMultiplier(rarity);
  return Math.ceil(base * (QUALITY_BANK[quality] ?? 1) * (TECH_ORIGIN_MULT[origin] ?? 1)) + 10 * Math.max(0, Number(failures) || 0);
}

/** Таблица Верфей: Успехи в месяц, какие корпуса и узлы по силам. */
export const SHIPYARDS = {
  major:   { label: "Крупная судоверфь, мир-кузня, адская кузня, база Флота", perMonth: 15, toolBonus: 30, hulls: "любые", nodeRMax: Infinity },
  good:    { label: "Мир-улей, мир-крепость, промышленный, цивилизованный и подобные миры", perMonth: 10, toolBonus: 20, hulls: "до крейсеров включительно", nodeRMax: 3 },
  basic:   { label: "Станции, колонии, фронтир, агромиры и прочие", perMonth: 5, toolBonus: 10, hulls: "транспорты, рейдеры, фрегаты", nodeRMax: 1 }
};
/** Таблица Числа рабочих. */
export const CREW_SIZE_SUCCESSES = { half: -5, normal: 0, double: 10, quadruple: 20 };
/** Таблица Мастерства рабочих по Пределу комбинированного теста. */
export function workerSkillSuccesses(threshold) {
  const t = Number(threshold) || 0;
  return t >= 70 ? 30 : t >= 50 ? 25 : t >= 35 ? 20 : t >= 21 ? 15 : 10;
}

/**
 * Успехи верфи в месяц: верфь + рабочие + мастерство, сложность ±5 за каждые ±10,
 * не меньше 10; спешка — ×1,5.
 */
export function yardMonthlySuccesses({ yard = "good", crew = "normal", skill = 35, difficulty = 0, rush = false } = {}) {
  const base = (SHIPYARDS[yard]?.perMonth ?? 0) + (CREW_SIZE_SUCCESSES[crew] ?? 0) + workerSkillSuccesses(skill)
    + Math.trunc((Number(difficulty) || 0) / 10) * 5;
  const n = Math.max(10, base);
  return rush ? Math.floor(n * 1.5) : n;
}

/** Месяцев до спуска со стапеля. */
export const buildMonths = (bank, perMonth) => Math.ceil((Number(bank) || 0) / Math.max(1, Number(perMonth) || 1));

/** Модификатор теста руководителя постройки: инструменты, Качество, спешка, Редкость. */
export function leaderTestMod({ yard = "good", quality = "common", rush = false, rarityMod = 0 } = {}) {
  return (SHIPYARDS[yard]?.toolBonus ?? 0) + (NODE_QUALITY_MODS[quality] ?? 0) + (rush ? -20 : 0) + (Number(rarityMod) || 0);
}

/** Бонус Груза Материалов к тесту руководителя: R ≤ 0 → +5, R 1 → +10, далее +5 за ступень. */
export const materialsBonus = r => 5 + 5 * Math.max(0, Number(r) || 0);

/** Таблица Обстоятельств постройки (1d10) → ключ Предыстории корабля (null — Освящённый спуск). */
export const BUILD_CIRCUMSTANCES = [
  { roll: 1, name: "Освящённый спуск", history: null, note: "Предыстории нет; Характер машинного духа бросают дважды и выбирают." },
  { roll: 2, name: "Реликвия в закладке", history: "reliquary" },
  { roll: 3, name: "Памятник заказчику", history: "emissary" },
  { roll: 4, name: "По канонам Марса", history: "explorator" },
  { roll: 5, name: "Тайная постройка", history: "wolf" },
  { roll: 6, name: "Чужацкие детали", history: "xenophile" },
  { roll: 7, name: "В долг", history: "kabal" },
  { roll: 8, name: "Сырой варп-двигатель", history: "warpEngine" },
  { roll: 9, name: "Кровь на стапеле", history: "haunted" },
  { roll: 10, name: "Культ стапеля", history: "deathCult" }
];
/** Бросок Обстоятельств (1d10; при спешке или Критическом Провале руководителя — 1d5 + 5). */
export const buildCircumstance = roll => BUILD_CIRCUMSTANCES[Math.max(1, Math.min(10, Number(roll) || 1)) - 1];

/** Обслуживание: что может случиться за каждый Провал (выбирает МИ). */
export const UPKEEP_FAILURE_EFFECTS = [
  "Один узел не работает до успешного Обслуживания.",
  "Качество одного узла снижается на шаг.",
  "Штрафы к определённым действиям корабля.",
  "Одно негативное Свойство величиной 5 (например, Maneuverable (−5)).",
  "Пищевые склады, плазменный бак и крюйт-камеры пополняются только наполовину."
];
