// module/rules/corruption-thresholds.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПОРОГИ ПОРЧИ (корбук, «VII. Бесчестие и Порча», стр. 439–441; core-10 п.5–8).
//  Чистые функции; Foundry-обвязка — combat/corruption-thresholds.mjs.
//
//  Пороги мутации:   Человек 10/20/40/60/80, Механикум 10/30/50/70/90,
//                    Десантник 10/30/60/90. «Пересечение порога мутации второй
//                    раз… не дает мутаций» — пройденные пороги в флаге актора.
//  Чистые (лоялисты): на пороге тесты «двух Характеристик по своему выбору
//                    +0», мутации нет при хотя бы одном Успехе; на следующем
//                    пороге — две ДРУГИЕ; всегда «от Провала»; мутация одна —
//                    новая заменяет старую; Cor 100 — «становится Хаоситом с Cor 10».
//                    Лоялисты-Десантники игнорируют первые 2 порога (rules/character.mjs).
//  Cor 100:          Inf < 100 — Отродье Варпа; Inf ≥ 100 — Возвышение, если
//                    выполнено его условие, иначе «на грани» (остаётся в своей
//                    форме, пока Cor не опустится ниже 100 раньше Inf).
//  Насыщение:        с Cor 90 нет Порчи от Феноменов, Прорывов, Отвращения Варпа
//                    и атак Одержимостью (кроме лоялистов).
// ════════════════════════════════════════════════════════════════════════════

export const MUTATION_THRESHOLDS = Object.freeze({
  human:      [10, 20, 40, 60, 80],
  mechanicus: [10, 30, 50, 70, 90],
  astartes:   [10, 30, 60, 90]
});
export const PASSED_FLAG = "mutationThresholdsPassed";
export const PURE_CHARS_FLAG = "pureTestedChars";
export const ASCENSION_PENDING_FLAG = "ascensionPending";
export const SATURATION_COR = 90;
export const COR_MAX = 100;
export const INF_ASCEND = 100;
/** Источники, от которых насыщенный (Cor 90+) не получает Порчи. */
export const SATURATION_SOURCES = Object.freeze(["phenomenon", "peril", "aversion", "possession"]);

/** Таблица порогов: Десантник, Механикум или Человек. */
export function thresholdTable({ astartes = false, mechanicus = false } = {}) {
  if (astartes) return MUTATION_THRESHOLDS.astartes;
  return mechanicus ? MUTATION_THRESHOLDS.mechanicus : MUTATION_THRESHOLDS.human;
}

/**
 * Пороги, впервые пересечённые ростом Порчи old → new (порог 100 — не мутация).
 * passed — уже пройденные; нет флага (персонаж старше этой механики) —
 * пройденными считаются пороги не выше прежней Порчи.
 */
export function newlyCrossed(oldCor, newCor, table, passed = null) {
  const o = Number(oldCor) || 0, n = Number(newCor) || 0;
  if (n <= o) return [];
  const done = new Set(Array.isArray(passed) ? passed : table.filter(t => t <= o));
  return table.filter(t => t > o && t <= n && !done.has(t));
}

/** Новый список пройденных порогов. */
export function passedAfter(oldCor, table, passed, crossed) {
  const base = Array.isArray(passed) ? passed : table.filter(t => t <= (Number(oldCor) || 0));
  return [...new Set([...base, ...crossed])].sort((a, b) => a - b);
}

/** Насыщение Порчей: эта Порча не начисляется. */
export function corruptionSaturated({ cor = 0, alignment = "", source = "" } = {}) {
  return alignment !== "loyalist" && (Number(cor) || 0) >= SATURATION_COR && SATURATION_SOURCES.includes(source);
}

/** Исход Cor 100: "loyalist" | "spawn" | "brink" (Inf ≥ 100 — решает Мастер: Возвышение или «на грани»). */
export function cor100Outcome({ alignment = "", inf = 0 } = {}) {
  if (alignment === "loyalist") return "loyalist";
  return (Number(inf) || 0) >= INF_ASCEND ? "brink" : "spawn";
}

/**
 * «На грани» (флаг ascensionPending) после правки Порчи/Бесчестия:
 * "saved" — Cor ниже 100; "spawn" — Inf ниже 100; null — без изменений.
 * Cor проверяется первым: «если только его Cor не опустится первой».
 */
export function brinkUpdate({ cor = 0, inf = 0 } = {}) {
  if ((Number(cor) || 0) < COR_MAX) return "saved";
  if ((Number(inf) || 0) < INF_ASCEND) return "spawn";
  return null;
}

/** Чистые: доступные для теста Характеристики (без уже использованных). */
export function pureAvailableChars(all, used = []) {
  const u = new Set(used ?? []);
  return (all ?? []).filter(k => !u.has(k));
}

/** Чистые: итог двух тестов — мутации нет, если хотя бы один Успех. */
export const pureResisted = results => (results ?? []).some(r => r?.success);

// ── Чистые: одна мутация, переброс при обращении (стр. 439; пачка 10, хвост 04.12) ─
// «Такой персонаж может иметь только одну мутацию… новая мутация заменяет старую».
// «Достигает Cor 100… становится Хаоситом с Cor 10 и может перебросить свою
// мутацию уже без провала, или получить её, если до сих пор не было мутаций».
// «Император Хранит»: способные манифестировать Чудеса Веры иммунны к мутациям,
// на Cor 100 — тест W+0, при Успехе могут попытаться убить себя.

/** Возможность «Чудеса Веры» (выдаётся Конструктором через grantFlag). */
export const FAITH_MIRACLES_CAPABILITY = "faith.miracles";

/**
 * Собственные мутации из таблицы «Общие мутации»: не Дары Богов (system.god)
 * и не выданные другим предметом (grantedByItem).
 */
export function ownCommonMutations(items, exceptId = null) {
  return [...(items ?? [])].filter(i => i?.type === "mutation" && i.id !== exceptId
    && !i.system?.god && !i.flags?.["warhammer-dbc"]?.grantedByItem);
}

/**
 * Что заменяет новая мутация Чистого: одна прежняя — её; несколько (был Хаоситом
 * раньше) — не угадывать, решает Мастер; нет — заменять нечего.
 * @returns {{replace: object|null, ambiguous: boolean}}
 */
export function pureReplaceTarget(items, newItemId) {
  const old = ownCommonMutations(items, newItemId);
  if (old.length === 1) return { replace: old[0], ambiguous: false };
  return { replace: null, ambiguous: old.length > 1 };
}
