// module/rules/system-gen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Генератор системы по Книге Пустоты v4, гл. XV: особенности, звёзды, зоны и
//  элементы системы. Чистые функции; бросок — параметр dN(n) → 1..n, чтобы
//  тесты подставляли свои кубики. Таблицы — VOID_SYSTEM_TABLES (из книги).
// ════════════════════════════════════════════════════════════════════════════

import { VOID_SYSTEM_TABLES as T } from "../constants/void-system-tables.mjs";

export const defaultDie = n => Math.floor(Math.random() * n) + 1;
const d100 = dN => dN(100);

/** Строка таблицы книги по броску (и группе, если таблица разбита на группы). */
export function tableRow(title, roll, group) {
  const t = T[title];
  // Поиск строки диапазона, не тест d100 (сторож d100-manual-compare-ratchet).
  return t?.rows.find(r => (!group || r.group === group) && r.lo <= roll && r.hi >= roll) ?? null;
}
const cell = (title, roll, group, i = 0) => tableRow(title, roll, group)?.cells[i] ?? "";

// ── Особенности системы ────────────────────────────────────────────────────
const FEATURE_KEYS = { "Богатая": "bountiful", "Гравитационные волны": "gravityTides", "Гавань": "haven",
  "Зловещая": "illOmened", "Логово пиратов": "pirateDen", "Руины империи": "ruinedEmpire",
  "Звездоплаватели": "starfarers", "Звёздная аномалия": "stellarAnomaly", "Варп-штиль": "warpStasis",
  "Варп-турбулентность": "warpTurbulence" };

/** 1d5 −2 (минимум 1) бросков по Таблице Особенностей, дубли перебрасываются. */
export function rollSystemFeatures(dN = defaultDie) {
  const n = Math.max(1, dN(5) - 2), out = new Set();
  for (let guard = 0; out.size < n && guard < 50; guard++) out.add(FEATURE_KEYS[cell("Таблица Особенностей системы", dN(10))]);
  return [...out];
}

// ── Звёзды ────────────────────────────────────────────────────────────────
export const STAR_TYPES = { "Мощная": "mighty", "Энергичная": "vigorous", "Яркая": "luminous", "Тусклая": "dull", "Аномальная": "anomalous" };
const TYPE_NAME = Object.fromEntries(Object.entries(STAR_TYPES).map(([k, v]) => [v, k]));
const TYPE_POWER = { mighty: 0, vigorous: 1, anomalous: 2, luminous: 3, dull: 4 };
export const STAR_CLASS_KEYS = { "Голубой гигант": "blueGiant", "Бело-голубая звезда": "blueWhite", "Сверхгигант": "supergiant",
  "Белая звезда": "whiteStar", "Жёлто-белая звезда": "yellowWhite", "Жёлтый карлик": "yellowDwarf",
  "Оранжевый карлик": "orangeDwarf", "Красный карлик": "redDwarf", "Красный гигант": "redGiant",
  "Белый карлик": "whiteDwarf", "Нейтронная звезда": "neutronStar", "Пульсар": "pulsar", "Чёрная дыра": "blackHole",
  "Вспыхивающая звезда": "flareStar", "Протозвезда": "protostar", "Переменная звезда": "variable" };
const CLASS_TYPE = Object.fromEntries((T["Таблица Класса звезды"]?.rows || []).map(r => [STAR_CLASS_KEYS[r.cells[0]], STAR_TYPES[r.group]]));
export const starTypeOfClass = cls => CLASS_TYPE[cls] || "luminous";

export const rollStarType = (dN = defaultDie, { noAnomalous = false } = {}) => {
  for (;;) { const t = STAR_TYPES[cell("Таблица Типа звезды", dN(10))]; if (!(noAnomalous && t === "anomalous")) return t; }
};
export const rollStarClass = (type, dN = defaultDie) => STAR_CLASS_KEYS[cell("Таблица Класса звезды", dN(10), TYPE_NAME[type])];

/**
 * Звёзды системы: число (1d100 или count), тип (1–7 общий, 8–10 у каждой свой,
 * без Аномальной), класс у каждой, главная — самая мощная (первая в списке).
 * forcedClass — класс главной звезды, выбранный ГМом.
 */
export function rollStars(dN = defaultDie, { count, forcedClass } = {}) {
  const n = Number(count) > 0 ? Math.min(7, Number(count)) : Number(cell("Таблица Числа звёзд", d100(dN), undefined, 1)) || 1;
  const shared = n === 1 || dN(10) <= 7;
  const firstType = forcedClass ? starTypeOfClass(forcedClass) : rollStarType(dN);
  const stars = [];
  for (let i = 0; i < n; i++) {
    const type = i === 0 || shared ? firstType : rollStarType(dN, { noAnomalous: true });
    stars.push({ type, cls: i === 0 && forcedClass ? forcedClass : rollStarClass(type, dN) });
  }
  if (!forcedClass) stars.sort((a, b) => TYPE_POWER[a.type] - TYPE_POWER[b.type]);
  const group = n === 2 ? "Две звезды" : n === 3 ? "Три звезды" : "Четыре звезды и больше";
  const arrangement = n > 1 ? cell("Таблица Расположения звёзд", dN(10), group) : "";
  return { stars, arrangement };
}

// ── Зоны ──────────────────────────────────────────────────────────────────
export const ZONE_KEYS = ["innerCauldron", "primaryBiosphere", "outerReaches"];
const ZONE_GROUP = { innerCauldron: "Котёл", primaryBiosphere: "Биосфера", outerReaches: "Пределы" };
const TYPE_ZONES = { mighty: { innerCauldron: "strong", primaryBiosphere: "weak" }, luminous: { innerCauldron: "weak" }, dull: { outerReaches: "strong" } };
const CLASS_ZONES = { supergiant: { outerReaches: "strong" }, redDwarf: { primaryBiosphere: "weak" }, redGiant: { innerCauldron: "weak" },
  whiteDwarf: { primaryBiosphere: "weak" }, neutronStar: { primaryBiosphere: "weak" }, pulsar: { primaryBiosphere: "weak" }, blackHole: { primaryBiosphere: "none" } };

/** Сила зон звезды: normal / strong / weak / none (тип, затем класс). */
export function zoneStrengths({ type, cls }) {
  return { innerCauldron: "normal", primaryBiosphere: "normal", outerReaches: "normal", ...TYPE_ZONES[type], ...CLASS_ZONES[cls] };
}

/** Число элементов зоны: 1d5, сильная +2, слабая −2 (минимум 1); плотность −1/+2; mod — поправка кратной звезды. */
export function zoneElementCount(strength, dN = defaultDie, { density = "normal", mod = 0 } = {}) {
  if (strength === "none") return 0;
  let n = dN(5) + (strength === "strong" ? 2 : strength === "weak" ? -2 : 0);
  n = Math.max(1, n);
  if (density === "sparse") n = Math.max(1, n - 1); else if (density === "rich") n += 2;
  return Math.max(1, n + mod);
}

const ELEMENT_KEYS = { "Ничего нет": null, "Скопление астероидов": "asteroidCluster", "Пояс астероидов": "asteroidBelt",
  "Пылевое облако": "dustCloud", "Газовый гигант": "gasGiant", "Гравитационные волны": "gravityRiptide", "Планета": "planet",
  "Всплески радиации": "radiationField", "Солнечные вспышки": "solarFlares", "Варп-врата": "warpGate",
  "Навигационный буй": "navBuoy", "Заброшенная станция": "station", "Кладбище звездолётов": "derelict", "Корабль-ковчег": "arkShip" };
export const rollZoneElement = (zone, dN = defaultDie) => ELEMENT_KEYS[cell("Таблица Элементов системы", d100(dN), ZONE_GROUP[zone])] ?? null;

/**
 * Хозяева зон кратной системы по Таблице Расположения: [{stars:[индексы], zones:{зона:{strength, mod}|null}}].
 * Широкая пара — у второй звезды каждая зона на 2 элемента меньше; Звезда-спутник —
 * только Внешние пределы с 1d5 −2 (минимум 1) элементами.
 */
export function starHosts(stars, arrangement) {
  const full = i => ({ stars: [].concat(i), zones: Object.fromEntries(ZONE_KEYS.map(z => [z, { strength: zoneStrengths(stars[[].concat(i)[0]])[z], mod: 0 }])) });
  const wide = i => { const h = full(i); for (const z of ZONE_KEYS) h.zones[z].mod = -2; return h; };
  const companion = i => ({ stars: [i], zones: { innerCauldron: null, primaryBiosphere: null, outerReaches: { strength: "weak", mod: 0 } } });
  const rest = from => stars.slice(from).map((_, k) => companion(from + k));
  const n = stars.length;
  if (n === 1) return [full(0)];
  switch (arrangement) {
    case "Тесная пара": return [full([0, 1])];
    case "Широкая пара": return [full(0), wide(1)];
    case "Звезда-спутник": return [full(0), companion(1)];
    case "Пара и спутник": return [full([0, 1]), companion(2)];
    case "Тройка": return [full(0), wide(1), companion(2)];
    case "Две пары": return [full([0, 1]), wide([2, 3]), ...rest(4)];
    case "Иерархия": return [full(0), wide(1), ...rest(2)];
    default: return [full(0), ...rest(1)];
  }
}

/** Пояснение к расположению звёзд — эффект из таблицы книги. */
export const arrangementNote = arrangement => (T["Таблица Расположения звёзд"]?.rows.find(r => r.cells[0] === arrangement)?.cells[1]) || "";

/**
 * Обязательные добавки класса звезды: Нейтронная и Пульсар — Всплески радиации,
 * Вспыхивающая — Солнечные вспышки, Протозвезда — 1d5 Пылевых облаков; Чёрная
 * дыра — особенность Звёздная аномалия.
 */
export function classExtras(cls, dN = defaultDie) {
  if (cls === "neutronStar" || cls === "pulsar") return { ensure: ["radiationField"], add: [], features: [] };
  if (cls === "flareStar") return { ensure: ["solarFlares"], add: [], features: [] };
  if (cls === "protostar") return { ensure: [], add: Array.from({ length: dN(5) }, () => "dustCloud"), features: [] };
  if (cls === "blackHole") return { ensure: [], add: [], features: ["stellarAnomaly"] };
  return { ensure: [], add: [], features: [] };
}

/**
 * Первые эффекты особенностей для состава системы: Богатая — +1 пояс или
 * скопление; Гравитационные волны — +1d5 волн; Гавань — +1 планета в каждую
 * зону; Звездоплаватели — не меньше 4 планет; Звёздная аномалия — на 2 планеты меньше.
 */
export function featureComposition(features, dN = defaultDie) {
  const f = new Set(features), add = [];
  if (f.has("bountiful")) add.push({ key: dN(2) === 1 ? "asteroidBelt" : "asteroidCluster" });
  if (f.has("gravityTides")) for (let i = dN(5); i > 0; i--) add.push({ key: "gravityRiptide" });
  if (f.has("haven")) for (const zone of ZONE_KEYS) add.push({ key: "planet", zone });
  return { add, minPlanets: f.has("starfarers") ? 4 : 0, removePlanets: f.has("stellarAnomaly") ? 2 : 0 };
}

// ── Подробности элементов ──────────────────────────────────────────────────
const line = (label, text) => `<p><b>${label}:</b> ${text}</p>`;

/** Что за элемент нашли: строки для заметок ГМ по разделам «Элементы системы». */
export function elementDetails(key, dN = defaultDie) {
  const out = [];
  if (key === "asteroidBelt" || key === "asteroidCluster") {
    const r = dN(10);
    if (r >= 8 && r <= 9) out.push(line("Астероид с сигнатурой", cell("Таблица Астероидов с сигнатурой", dN(10))));
    if (r === 10) out.push(line("Заброшенный рудник", cell("Таблица Заброшенных рудников", dN(10))));
  } else if (key === "station") {
    const row = tableRow("Таблица Происхождения станции", d100(dN));
    if (row) out.push(line(row.cells[0], row.cells[1]));
    if (dN(10) >= 8) out.push(line("Редкая станция", cell("Таблица Редких станций", dN(10))));
  } else if (key === "navBuoy") {
    out.push(line("Навигационный буй", cell("Таблица Навигационных буев", dN(10))));
  } else if (key === "derelict") {
    const lone = dN(10) <= 3;
    const row = tableRow("Таблица Происхождения кладбища звездолётов", d100(dN));
    if (row) out.push(line(lone ? `Одиночный остов (${row.cells[0]})` : row.cells[0], lone ? "1 корабль любого класса." : row.cells[1]));
    if (lone && dN(10) >= 8) out.push(line("Внутри остова", cell("Таблица Остовов", dN(10))));
    if (dN(10) >= 8) out.push(line("Недавний бой", cell("Таблица Недавних боёв", dN(10))));
  } else if (key === "arkShip") {
    out.push(line("Корабль-ковчег", cell("Таблица Кораблей-ковчегов", dN(10))));
  } else if (key === "warpGate") {
    const r = dN(10);
    out.push(line("Нрав врат", r <= 6 ? "стабильны" : r <= 9 ? `открываются раз в ${dN(10)} дн.` : "непредсказуемы: где выйдет корабль, решает МИ"));
  } else if (key === "radiationField") {
    out.push(line("Всплески радиации", `каждые ${dN(5)} дн.; DT в зоне вдвое меньше`));
  } else if (key === "solarFlares") {
    out.push(line("Солнечные вспышки", "каждый день 1d10, на 10+ вспышка: 1d5 попаданий макробатареи 1d10 +3"));
  }
  return out.join("");
}
