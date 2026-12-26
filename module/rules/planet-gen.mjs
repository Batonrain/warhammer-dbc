// module/rules/planet-gen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Создание планет по Книге Пустоты v4, гл. XV: тело, гравитация, орбитальные
//  особенности, атмосфера, климат, обитаемость, континенты, луны. Бросок — dN.
// ════════════════════════════════════════════════════════════════════════════

import { defaultDie, tableRow } from "./system-gen.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROCKY = "Каменистые планеты", GIANT = "Газовые гиганты";

// ── Тело ──────────────────────────────────────────────────────────────────
const BODY = {
  "Малая масса": { size: "lowDensity", grav: -7, resAs: "small" },
  "Маленький": { size: "small", grav: -5 },
  "Маленький и плотный": { size: "smallDense", grav: 0, resAs: "small", abundance: 10 },
  "Большой": { size: "large", grav: 0 },
  "Большой и плотный": { size: "largeDense", grav: 5, resAs: "large", abundance: 10 },
  "Огромный": { size: "vast", grav: 4 },
  "Газовый карлик": { size: "gasDwarf", grav: -5 },
  "Газовый гигант": { size: "gasGiantStd", grav: 0 },
  "Огромный газовый гигант": { size: "gargantuan", grav: 3 },
  "Коричневый карлик": { size: "brownDwarf", grav: 0, titanic: true }
};
/** Порядок размеров: луна не крупнее своей каменистой планеты. */
const SIZE_ORDER = ["lowDensity", "small", "smallDense", "large", "largeDense", "vast"];

export function rollBody(isGiant, dN = defaultDie, { zone } = {}) {
  const name = tableRow("Таблица Тела планеты", dN(10), isGiant ? GIANT : ROCKY)?.cells[0];
  const b = { name, ...BODY[name] };
  // Огромный газовый гигант вне Котла: на 8+ — титан; его луны и луны Коричневого карлика — на зону ближе к звезде.
  if (b.size === "gargantuan" && zone !== "innerCauldron") { b.moonsCloser = true; if (dN(10) >= 8) b.titanic = true; }
  if (b.size === "brownDwarf") b.moonsCloser = true;
  return b;
}

// ── Гравитация и орбита ────────────────────────────────────────────────────
const GRAV = {
  "Низкая": { key: "low", orbit: -10, atmo: -2, feats: d => d(5) - 3 },
  "Нормальная": { key: "normal", orbit: 0, atmo: 0, feats: d => d(5) - 2 },
  "Высокая": { key: "high", orbit: 10, atmo: 1, feats: d => d(5) - 1 },
  "Слабая": { key: "weak", orbit: 10, feats: d => d(10) - 5 },
  "Сильная": { key: "strong", orbit: 15, feats: d => d(10) - 3 },
  "Мощная": { key: "powerful", orbit: 20, feats: d => d(10) + 2 },
  "Титаническая": { key: "titanic", orbit: 30, feats: d => d(5) + d(5) + d(5) + 3 }
};

export function rollGravity(isGiant, body, dN = defaultDie) {
  const name = body.titanic ? "Титаническая"
    : tableRow("Таблица Гравитации", clamp(dN(10) + (body.grav || 0), 1, 10), isGiant ? GIANT : ROCKY)?.cells[0];
  return { name, ...GRAV[name] };
}

/** Орбитальные особенности: число бросков по гравитации (минимум 1), луны — отдельным счётом. */
export function rollOrbitalFeatures(isGiant, grav, dN = defaultDie) {
  const n = Math.max(1, grav.feats(dN));
  const out = { features: [], moons: 0 };
  for (let i = 0; i < n; i++) {
    const name = tableRow("Таблица Орбитальных особенностей", clamp(dN(100) + grav.orbit, 1, 100), isGiant ? GIANT : ROCKY)?.cells[0];
    if (name === "Луна") out.moons++;
    else if (name && name !== "Никаких особенностей") out.features.push(name);
  }
  return out;
}

// ── Атмосфера, климат, обитаемость ─────────────────────────────────────────
const PRESENCE = { "Отсутствует": "none", "Тонкая": "thin", "Умеренная": "moderate", "Плотная": "heavy" };
const COMPOSITION = { "Смертельная": "deadly", "Коррозионная": "corrosive", "Токсичная": "toxic", "Заражённая": "tainted", "Чистая": "pure" };

/** Вид атмосферы с нужным Составом (перебрасывается, пока Состав не совпадёт). */
function rollKind(composition, dN) {
  for (let guard = 0; guard < 30; guard++) {
    const r = tableRow("Таблица Вида атмосферы", dN(10));
    if (!composition || COMPOSITION[r.cells[1]] === composition) return { kind: r.cells[0], composition: COMPOSITION[r.cells[1]], effect: r.cells[2] };
  }
  return null;
}

/** Гигант — всегда Плотная, Состав из Вида; каменистая — Наличие (+гравитация) и Состав; Гавань +1/+2. */
export function rollAtmosphere(isGiant, grav, dN = defaultDie, { haven = false } = {}) {
  if (isGiant) { const k = rollKind(null, dN); return { presence: "heavy", type: k.composition, kind: k.kind, kindEffect: k.effect }; }
  const presence = PRESENCE[tableRow("Таблица Наличия атмосферы", clamp(dN(10) + (grav.atmo || 0) + (haven ? 1 : 0), 1, 10))?.cells[0]];
  if (presence === "none") return { presence };
  const type = COMPOSITION[tableRow("Таблица Состава атмосферы", clamp(dN(10) + (haven ? 2 : 0), 1, 10))?.cells[0]];
  const k = ["toxic", "corrosive", "deadly"].includes(type) ? rollKind(type, dN) : null;
  return { presence, type, ...(k ? { kind: k.kind, kindEffect: k.effect } : {}) };
}

const CLIMATE_STEPS = ["burning", "hot", "temperate", "cold", "ice"];
/** Без атмосферы: Котёл — Пылающий, Пределы — Ледяной, Биосфера — то или другое; с ней 1d10 −6 / +6. Углекислая — на ступень теплее. */
export function rollClimate(zone, atmo, dN = defaultDie) {
  if (atmo.presence === "none") return zone === "innerCauldron" ? "burning" : zone === "outerReaches" ? "ice" : (dN(2) === 1 ? "burning" : "ice");
  const r = dN(10) + (zone === "innerCauldron" ? -6 : zone === "outerReaches" ? 6 : 0);
  let i = r <= 0 ? 0 : r <= 3 ? 1 : r <= 7 ? 2 : r <= 10 ? 3 : 4;
  if (atmo.kind === "Углекислая") i = Math.max(0, i - 1);
  return CLIMATE_STEPS[i];
}

const HABIT = { "Негостеприимная": "inhospitable", "Связанная вода": "trappedWater", "Жидкая вода": "liquidWater", "Ограниченная экосистема": "limitedEcosystem", "Зелёная": "verdant" };
/** Только Заражённая и Чистая атмосфера; Жаркий/Холодный −2, Пылающий/Ледяной −7 и не выше 3; Гавань +2; Протозвезда — не выше Жидкой воды. */
export function rollHabitability(atmo, climate, dN = defaultDie, { haven = false, protostar = false } = {}) {
  if (!["tainted", "pure"].includes(atmo.type)) return "inhospitable";
  const extreme = climate === "burning" || climate === "ice";
  let r = dN(10) + (climate === "hot" || climate === "cold" ? -2 : extreme ? -7 : 0) + (haven ? 2 : 0);
  if (extreme) r = Math.min(3, r);
  if (protostar) r = Math.min(5, r);
  return HABIT[tableRow("Таблица Обитаемости", clamp(r, 1, 10))?.cells[0]];
}

/** Несколько континентов: 8+ на 1d10, при воде или жизни — 4+. */
export const rollContinents = (habitability, dN = defaultDie) =>
  dN(10) >= (["liquidWater", "limitedEcosystem", "verdant"].includes(habitability) ? 4 : 8);

const ZONE_CLOSER = { outerReaches: "primaryBiosphere", primaryBiosphere: "innerCauldron", innerCauldron: "innerCauldron" };

/**
 * Планета или луна целиком. Луна (parent) не крупнее своей каменистой планеты,
 * без орбитальных особенностей; климат по зоне планеты (у Огромного газового
 * гиганта и Коричневого карлика — на зону ближе). Гавань: haven — +2 к Обитаемости
 * всем планетам, havenAtmo — +1/+2 к атмосфере только добавленным особенностью.
 */
export function generatePlanet({ zone, isGiant = false, haven = false, havenAtmo = false, protostar = false, parent = null } = {}, dN = defaultDie) {
  let body = rollBody(isGiant, dN, { zone });
  if (parent && !parent.isGiant) {
    const max = SIZE_ORDER.indexOf(parent.size);
    for (let guard = 0; SIZE_ORDER.indexOf(body.size) > max && guard < 20; guard++) body = rollBody(false, dN, { zone });
    // Переброс не вывел в размер планеты (у «Малой массы» почти всё крупнее) — луна того же тела, что планета.
    if (SIZE_ORDER.indexOf(body.size) > max) {
      const [name, def] = Object.entries(BODY).find(([, v]) => v.size === parent.size);
      body = { name, ...def };
    }
  }
  const climateZone = parent?.moonsCloser ? ZONE_CLOSER[zone] : zone;
  const grav = rollGravity(isGiant, body, dN);
  const orbit = parent ? { features: [], moons: 0 } : rollOrbitalFeatures(isGiant, grav, dN);
  const atmo = rollAtmosphere(isGiant, grav, dN, { haven: havenAtmo });
  const climate = isGiant ? "" : rollClimate(climateZone, atmo, dN);
  const habitability = isGiant ? "inhospitable" : rollHabitability(atmo, climate, dN, { haven, protostar });
  const continents = !isGiant && rollContinents(habitability, dN);
  return { body, grav, orbit, atmo, climate, habitability, continents };
}
