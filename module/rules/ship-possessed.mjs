// module/rules/ship-possessed.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Одержимые узлы и Демонические корабли (Книга Пустоты v4, гл. XI).
// ════════════════════════════════════════════════════════════════════════════

/** Таблица Одержимых узлов: 1d5 → демон, отдельный 1d5 → его Inf. */
export const POSSESSED_NODE_DAEMONS = [
  { key: "U", label: "Демон Неделимого", inf: "1d10 + 5" },
  { key: "K", label: "Демон Кхорна", inf: "1d10 + 10" },
  { key: "N", label: "Демон Нургла", inf: "1d10 + 20" },
  { key: "S", label: "Демон Слаанеш", inf: "1d10 + 25" },
  { key: "T", label: "Демон Тзинча", inf: "1d10 + 30" }
];
const GODS = ["U", "K", "N", "S", "T"];

/** Таблица Свойств одержимых узлов: цена по демону U/K/N/S/T. */
export const POSSESSED_NODE_TRAITS = [
  { key: "warpFed", label: "Питается варпом", cost: [1, 1, 1, 1, 1], desc: "Unpowered, не потребляет Энергию." },
  { key: "selfRepair", label: "Самовосстановление", cost: [1, 1, 1, 1, 1], desc: "Повреждённый узел: каждый СХ 1d100 против DP корабля, Успех — как Срочный ремонт." },
  { key: "settled", label: "Уютно устроился", cost: [1, 1, 1, 1, 1], desc: "Не учитывается в предельном числе Одержимых узлов." },
  { key: "warHeat", label: "Жар войны", cost: [1, 1, 2, 2, 1], desc: "Не может Загореться." },
  { key: "mystery", label: "Тайна", cost: [3, 2, 2, 2, 1], desc: "Направленная авгурия находит узел только при 4+ Успехах." },
  { key: "ideal", label: "Идеальность", cost: [3, 3, 3, 2, 3], desc: "Качество узла +2 ступени (не выше Best.Q)." },
  { key: "autonomous", label: "Автономный", cost: [2, 2, 2, 2, 2], desc: "Не нужен экипаж, штрафы CP и CM не действуют." },
  { key: "insatiable", label: "Неутолимый", cost: [2, 2, 2, 2, 2], desc: "Свойство Self-Sustaining." },
  { key: "warpAffinity", label: "Варп-сродство", cost: [2, 2, 2, 2, 2], desc: "В бою в варпе: ±DP.b. к Движению, Повороту или Стрельбе, либо +5 × DP.b. к DT." },
  { key: "cultCare", label: "Забота о культе", cost: [3, 3, 2, 3, 3], desc: "Не разгерметизируется, пожар не распространяется." },
  { key: "perfection", label: "Совершенство", cost: [3, 3, 3, 2, 3], desc: "Control Features ещё +5 (только узлу с Control Features)." },
  { key: "brassForges", label: "Настройка на Медные Кузни", cost: [4, 3, 4, 4, 4], desc: "Свойство Robust Design (5)." },
  { key: "warpEnergies", label: "Варп-энергии", cost: [3, 3, 3, 3, 3], desc: "Unpowered и Breathing Heat (+DP.b.), не потребляет Энергию." },
  { key: "regeneration", label: "Регенерация", cost: [5, 5, 4, 5, 5], desc: "Уничтоженный узел: каждый день 1d100 против DP корабля (+10 в варпе), Успех — узел восстановлен." }
];

const bonus = v => Math.floor((Number(v) || 0) / 10);

/** Предел Одержимых узлов — DP.b. корабля; у Демонического корабля предела нет. */
export const possessedNodeMax = (dp, isDaemonShip = false) => (isDaemonShip ? Infinity : bonus(dp));

/** Очки черт: 1d5 (от Искажения) или Успехи ритуала, плюс DP.b. корабля и Inf.b. демона. */
export const possessedTraitPoints = ({ base = 0, dp = 0, inf = 0 } = {}) => (Number(base) || 0) + bonus(dp) + bonus(inf);

/** Цена свойства для демона (U/K/N/S/T). */
export function possessedTraitCost(traitKey, god) {
  const t = POSSESSED_NODE_TRAITS.find(x => x.key === traitKey);
  const i = GODS.indexOf(god);
  return t && i >= 0 ? t.cost[i] : null;
}

/** Самовосстановление и Регенерация: 1d100 против DP (Регенерация в варпе — DP + 10). */
export const possessedRecoveryCheck = (d100, dp, { inWarp = false } = {}) => (Number(d100) || 0) <= (Number(dp) || 0) + (inWarp ? 10 : 0);

/** Демонический корабль (100 DP): +20 ко всем ненулевым Характеристикам Осквернённого духа; Владычество −30, над узлом −10. */
export const DAEMON_SHIP = { charBonus: 20, dominionShip: -30, dominionNode: -10, repairSkill: "Forbidden Lore (Daemons)(W)" };
