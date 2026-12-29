// module/rules/drug-effects.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Действие препарата, пока он идёт (сверка Основной книги, пачка 4 «Химия и
//  импланты»). Чистая арифметика, без Foundry: Foundry-обвязка —
//  sheets/tabs/drugs.mjs (приём, пост-эффект), combat/drug-expiry.mjs (часы
//  Календаря), hooks.mjs (смена боевого Раунда).
//
//  Что здесь:
//   • срок в единицах книги. Книга меряет препараты то Раундами (Стимм 3d10,
//     Шквал T.b), то минутами (Тиск 2d10), то часами (Песчаник 1d5+3), то
//     сутками (Стимул T.b+2). Поле `durationUnit` говорит, чем мерить бросок
//     `duration`; у пост-эффекта своя пара `afterEffectDuration` +
//     `afterEffectDurationUnit` («штраф –20 на все тесты W в течение 1 часа»).
//     Раунд в этой системе worldTime не двигает (CONFIG.time.roundTime не
//     задан, см. hooks.mjs), поэтому в бою Раунды считает смена Раунда
//     (`roundsRemaining`), а вне боя — те же часы Календаря по 5 секунд на Раунд;
//   • «+X на тесты» (не к самой Характеристике). Потрошитель: «+30 на все
//     тесты A и P (не бонус к самим Характеристикам)». Правка Характеристики
//     меняет и её Бонус (A.b — движение, T.b — поглощение), поэтому такие
//     препараты пишут `testMods` («basedon:ag=30; basedon:per=30») — та же
//     нотация, что штраф без дозы Зависимости (drug-withdrawal.mjs::
//     parsePenaltyMods). Источник правил «drugActive» (rules/sources.mjs).
//     `statMods` остаётся для препаратов, где книга пишет «+30 к A и P» (Тиск,
//     Сатрофин, Роза) — там правка Характеристики верна;
//   • урон в Характеристики пост-эффекта: «Наносит 1d5 урона в S и T» (Шквал),
//     «5d10 урона в S и A (бросать один раз для обоих)» (Стимул). Поле `stat`
//     принимает список через запятую, бросок один на все.
//
//  ЛИСТ: файл импортируется из sources.mjs, поэтому сам ничего не тянет.
// ════════════════════════════════════════════════════════════════════════════

import { parsePenaltyMods } from "./drug-withdrawal.mjs";
import { SECONDS_PER_ROUND, plural } from "./condition-duration.mjs";
import { mechFormulaTotalSafe } from "./mech-formula.mjs";

export { SECONDS_PER_ROUND };

/** Единицы срока препарата → секунды игрового времени. "" — вручную. */
export const DRUG_DURATION_UNITS = {
  rounds:  SECONDS_PER_ROUND,
  minutes: 60,
  hours:   3600,
  days:    86400
};

/** Подпись единицы для карточки: «3 Раунда», «2 часа». */
const UNIT_WORDS = {
  rounds:  ["Раунд", "Раунда", "Раундов"],
  minutes: ["минута", "минуты", "минут"],
  hours:   ["час", "часа", "часов"],
  days:    ["сутки", "суток", "суток"]
};

/** «12 минут», «1 час»; "" — единица не задана. */
export function drugDurationLabel(amount, unit) {
  const words = UNIT_WORDS[unit];
  const n = Math.max(0, Math.round(Number(amount) || 0));
  return words ? `${n} ${plural(n, words)}` : "";
}

/** Единица задана и понятна. */
export const isTimedUnit = unit => Object.prototype.hasOwnProperty.call(DRUG_DURATION_UNITS, unit);

/**
 * Отметка конца действия (worldTime, секунды) для броска срока `amount` в
 * единицах `unit`. null — единица не задана или срок не положительный (тогда
 * действие снимают кнопкой, как раньше). Ноль как «нет» не годится: нулевая
 * отметка времени мира — настоящий момент.
 */
export function drugExpiryAt(amount, unit, now) {
  const n = Number(amount);
  if (!isTimedUnit(unit) || !Number.isFinite(n) || n <= 0) return null;
  return (Number(now) || 0) + Math.round(n * DRUG_DURATION_UNITS[unit]);
}

/** Сколько Раундов писать в счётчик боя: только для срока в Раундах. */
export const roundsCounterFor = (amount, unit) =>
  unit === "rounds" ? Math.max(0, Math.round(Number(amount) || 0)) : 0;

/**
 * Смена боевого Раунда: какие препараты дотикали. Берутся действующие (и
 * основной эффект, и пост-эффект) со сроком в Раундах; счётчик −1, ноль —
 * срок вышел.
 * @returns {{item: object, left: number, expired: boolean}[]}
 */
export function drugRoundTicks(items) {
  const out = [];
  for (const item of items ?? []) {
    if (item?.type !== "drug") continue;
    const sys = item.system ?? {};
    const fx = sys.activeEffect;
    if (!fx?.isActive) continue;
    const unit = fx.isAfterEffect ? sys.afterEffectDurationUnit : sys.durationUnit;
    if (unit !== "rounds") continue;
    const now = Math.round(Number(fx.roundsRemaining) || 0);
    if (now <= 0) continue;
    const left = now - 1;
    out.push({ item, left, expired: left <= 0 });
  }
  return out;
}

/**
 * Характеристики, в которые бьёт урон пост-эффекта: «s» или «s,t». Порядок
 * и повторы — как записано, пустые и мусор отброшены.
 */
export function charDamageStats(stat) {
  const seen = new Set();
  for (const raw of String(stat ?? "").split(",")) {
    const k = raw.trim().toLowerCase();
    if (/^[a-z]+$/.test(k)) seen.add(k);
  }
  return [...seen];
}

/**
 * Правила «+X на тесты» действующих препаратов: по одному на препарат. Пока идёт
 * основной эффект — `testMods`, пока идёт пост-эффект — `afterEffectTestMods`.
 * Срабатывают сами (auto), как штраф Зависимости: «принял ли препарат» никто не
 * решает галочкой.
 */
export function drugTestModRules(items) {
  const out = [];
  for (const item of items ?? []) {
    if (item?.type !== "drug") continue;
    const sys = item.system ?? {};
    const fx = sys.activeEffect;
    if (!fx?.isActive) continue;
    const text = fx.isAfterEffect ? sys.afterEffectTestMods : sys.testMods;
    const { mods } = parsePenaltyMods(text);
    if (!mods.length) continue;
    const label = `${item.name}${fx.isAfterEffect ? " (пост-эффект)" : ""}`;
    out.push({
      id: `drug.active.${item.id ?? item.name}`, label, when: {},
      effects: mods.map(m => ({ kind: "rollBonus", target: m.target, value: m.value, label, auto: true }))
    });
  }
  return out;
}

const CHAR_ABBR = { ws: "WS", bs: "BS", s: "S", t: "T", ag: "A", int: "I", per: "P", wp: "W", fel: "F", inf: "Inf" };
const SCOPE_WORDS = {
  all: "все тесты", initiative: "Инициатива", poison: "против ядов", fear: "Страх",
  suppression: "Подавление", social: "социальные", disease: "против болезней"
};

/** Одна область для подписи: «basedon:ag» → «тесты A». */
function scopeWord(target) {
  if (target.startsWith("basedon:")) return `тесты ${CHAR_ABBR[target.slice(8)] ?? target.slice(8)}`;
  if (target.startsWith("skill:")) return target.slice(6);
  return SCOPE_WORDS[target] ?? target;
}

/** «basedon:ag=30; initiative=10» → «тесты A +30, Инициатива +10». */
export function testModsLabel(text) {
  return parsePenaltyMods(text).mods.map(m => {
    const targets = Array.isArray(m.target) ? m.target : [m.target];
    return `${targets.map(scopeWord).join(" и ")} ${m.value > 0 ? "+" : "−"}${Math.abs(m.value)}`;
  }).join(", ");
}

/**
 * Сколько аблативных Ран препарат даёт в момент приёма: записи Конструктора poolMax
 * «Аблативные Раны» поднимают только максимум, пока препарат действует; сам пул
 * наполняет приём (Шквал, core стр. 282: «2×T.b аблативных Ран»).
 * @param {object} item     препарат
 * @param {object} rollData mechRollData(принявший)
 */
export function drugAblativeGrant(item, rollData = {}) {
  let total = 0;
  for (const g of item?.flags?.["warhammer-dbc"]?.mechanics ?? []) {
    if (g?.operator === "OR") continue;
    for (const e of g?.entries ?? []) {
      if (e?.kind === "poolMax" && e.poolTarget === "ablativeWounds") total += mechFormulaTotalSafe(e.value, rollData);
    }
  }
  return Math.max(0, total);
}
