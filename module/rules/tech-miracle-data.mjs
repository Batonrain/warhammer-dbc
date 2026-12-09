// module/rules/tech-miracle-data.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чтение данных профиля Техночуда (core-7 п.1, книга стр. 367–392) — чистые
//  функции, без Foundry. Данные перенесены из профилей книги генератором
//  (session-state/core-7/gen-data.mjs):
//
//   • X основного типа — числом (rating) или формулой (ratingFormula:
//     «Императив (I.b×2)» → «I.b*2»);
//   • рейтинги свойств атаки — формулами книги («Blast (I.b)», «Arc (7/1d10+½I.b)»,
//     «Extreme (11–X)»): движок свойств ждёт числа, кубики остаются строкой;
//   • подпись типа на листе — «Императив (4), Славословие (1)», а не шаблон
//     «Императива (X)» у чуда, у которого в книге «Тип: –».
//
//  `chars` — характеристики актора, уже с поправкой Качества Железа (тот же
//  объект, что у формулы урона в sheets/tabs/tech.mjs::activateTechMiracle).
// ════════════════════════════════════════════════════════════════════════════

import { mechRollData, mechFormulaTotalSafe } from "./mech-formula.mjs";
import { resolveCharFormula } from "../helpers/utils.mjs";
import { TECH_MIRACLE_TYPES } from "../constants/tech.mjs";

const DICE_RE = /\d*d\d+/i;

/** Данные формул с поправленными характеристиками (Железо меняет I и I.b). */
function rollDataFor(actor, chars) {
  const rd = mechRollData(actor);
  for (const [k, c] of Object.entries(chars ?? {})) {
    if (!(k in rd)) continue;
    rd[k] = Number(c?.bonus) || 0;
    rd[`${k}v`] = Number(c?.total) || 0;
  }
  return rd;
}

/** X основного типа: формула (если задана) или число rating. */
export function techRating(actor, item, chars = actor?.system?.characteristics) {
  const s = item?.system ?? {};
  const f = String(s.ratingFormula ?? "").trim();
  if (!f) return Number(s.rating) || 0;
  return Math.max(0, mechFormulaTotalSafe(f, rollDataFor(actor, chars)));
}

/**
 * Один рейтинг свойства атаки. Число — как есть. Строка: «X» (латиница) →
 * значение x, «I.b» и прочие «.b» → бонусы из chars; без кубиков — считается
 * до числа (ceil, floor, арифметика), с кубиками — остаётся формулой для Roll.
 */
export function techPropRating(rating, { actor, chars, x = 0 } = {}) {
  if (typeof rating !== "string") return rating;
  const raw = rating.trim();
  if (!raw || /^-?\d+(\.\d+)?$/.test(raw)) return raw === "" ? "" : Number(raw);
  // «X» отдельно или перед кубиком («Xd5»), но не внутри слова.
  const withX = raw.replace(/(?<![A-Za-z])X(?=d\d|[^A-Za-z]|$)/g, String(x));
  if (DICE_RE.test(withX)) {
    // «1d10+ceil(I.b/2)»: бонусы подставить, ceil/floor посчитать по частям вне кубиков.
    const subst = resolveCharFormula(withX, chars, Number(actor?.system?.corruptionBonus) || 0);
    return subst.replace(/(ceil|floor|round)\(([^()]*)\)/g, (m, fn, inner) =>
      String(mechFormulaTotalSafe(`${fn}(${inner})`, {})));
  }
  return mechFormulaTotalSafe(withX, rollDataFor(actor, chars));
}

/** Список свойств атаки Техночуда с посчитанными рейтингами. */
export function techPropRatings(props, ctx = {}) {
  return (props ?? []).map(p => ({
    ...p,
    rating: techPropRating(p?.rating, ctx),
    rating2: techPropRating(p?.rating2, ctx)
  }));
}

/** Подпись одного типа: «Анима», «Императив (I.b*2)» → с числом, если оно есть. */
function typeLabel(type, x) {
  const def = TECH_MIRACLE_TYPES[type];
  if (!def) return "";
  const base = def.label.replace(/\s*\(.*\)\s*$/, "").replace(/^Императива$/, "Императив");
  if (!/\(X/.test(def.label)) return base;
  return `${base} (${x})`;
}

/**
 * Подпись типа для листа: основной тип и доп. типы через запятую, X — уже
 * числом (формула — посчитана по актору). Чудо без моделируемого типа — «—».
 */
export function techTypeLabel(actor, item) {
  const s = item?.system ?? {};
  const parts = [];
  if (s.miracleType) parts.push(typeLabel(s.miracleType, techRating(actor, item)));
  for (const e of s.extraTypes ?? []) parts.push(typeLabel(e?.type, Number(e?.x) || 0));
  const out = parts.filter(Boolean).join(", ");
  return out || "—";
}

/**
 * «Тест: Автоматически» (книга, у 101 Техночуда): активация без броска —
 * удаётся сама с 1 Успехом (пачка Ж, 127-7-core). Хранится в testSkill:"auto"
 * (схема — свободная строка, тот же список на листе, что у навыков).
 */
export const TECH_AUTO_TEST = "auto";
export const techTestIsAuto = sys => String(sys?.testSkill ?? "") === TECH_AUTO_TEST;

/**
 * Срок Техночуда без Процесса (пачка Ж): { amount, unit } или null. Формула —
 * от данных записей Конструктора (mechItemRollData: «int» = I.b), «1» Раунд —
 * «до начала следующего Хода» (метка гаснет на Ходе техножреца в следующем Раунде).
 */
export function techDurationFor(item, rollData = {}) {
  const s = item?.system ?? {};
  if (s.process || !String(s.activeDuration ?? "").trim()) return null;
  const amount = Math.max(0, Math.floor(Number(mechFormulaTotalSafe(String(s.activeDuration), rollData)) || 0));
  return amount > 0 ? { amount, unit: s.activeUnit || "round" } : null;
}

/**
 * Число попаданий атаки Техночуда: «действует аналогично длинной очереди…
 * 1 попадание за каждый Успех» (Глаза Моравека, пачка Ж) — флаг hitsPerSuccess;
 * у прочих — одно.
 */
export function techHitsFor(item, deg) {
  return item?.flags?.["warhammer-dbc"]?.hitsPerSuccess ? Math.max(1, Math.floor(Number(deg) || 1)) : 1;
}

const TECH_DICE_RE = /\d*d\d+/i;
/** Срок без Процесса задан кубиком («1d5», «1d5+int») — бросается при активации. */
export function techDurationHasDice(item) {
  const s = item?.system ?? {};
  return !s.process && TECH_DICE_RE.test(String(s.activeDuration ?? ""));
}

/**
 * Формула броска срока: «int»/«I.b» и «x» заменены числами из rollData
 * (mechItemRollData), кубики остаются для Roll. Не кубик — null.
 */
export function techDurationDiceExpr(item, rollData = {}) {
  if (!techDurationHasDice(item)) return null;
  return String(item.system.activeDuration)
    .replace(/(?<![A-Za-z])I\.b(?![A-Za-z])/g, String(Number(rollData.int) || 0))
    .replace(/(?<![a-z.])int(?![a-z])/gi, String(Number(rollData.int) || 0))
    .replace(/(?<![a-z.])x(?![a-z])/gi, String(Number(rollData.x) || 0));
}
