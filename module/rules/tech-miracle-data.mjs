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
