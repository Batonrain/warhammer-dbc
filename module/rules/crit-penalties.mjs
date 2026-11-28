// module/rules/crit-penalties.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Временные штрафы к тестам после Критических Эффектов (core-14 п.1–2).
//
//  Книга (critical-tables.mjs) пишет их свободным текстом: «штраф –10 на все
//  тесты P и I на 1d5 раундов», «Тесты с применением этой руки получают штраф
//  –30 на 1 Раунд», «…на 1 час, или пока не получит Первую Помощь». Раньше
//  это оставалось текстом — игрок помнил сам.
//
//  Здесь — СВЕРЕННЫЙ список реальных формулировок таблицы (не широкий скан,
//  тот же подход, что у combat/crit-effect-parser.mjs): каждая строка — свой
//  регэксп, область и величина. Кнопка карточки крита (combat/
//  crit-penalties.mjs) бросает срок и пишет запись на актора:
//  flags.warhammer-dbc.critPenalties = [{ id, label, value, scope, side,
//  turnsLeft, until, firstAidClears }]. Срок в Раундах — число СВОИХ Ходов
//  носителя (снимается в конце его Хода, когда счётчик дошёл до 0); вне боя
//  не тикает. Срок в часах — по мировому времени (until), Первая Помощь
//  снимает, где книга так говорит.
//
//  Область (scope): список Характеристик, "all", "allExceptT", "physical"
//  (тот же набор, что у Пассажира: атаки и физические навыки — тест на
//  WS/BS/S/T/A), "arm" (атака оружием в руке попадания — side).
//
//  Буквы книги: P = per, I = int (Интеллект, не Инициатива), A = ag.
//  Чистый модуль: без Foundry.
// ════════════════════════════════════════════════════════════════════════════

export const CRIT_PENALTY_FLAG = "critPenalties";

const D = "[–−-]"; // книга пишет то «–», то «-»
const PHYSICAL_CHARS = ["ws", "bs", "s", "t", "ag"];

/** Сверенные строки таблицы: re (группа 1 — срок в Раундах, если есть), scope, value, hours. */
export const CRIT_PENALTY_ROWS = [
  { re: new RegExp(`штраф\\s+${D}10\\s+на\\s+все\\s+тесты\\s+P\\s+и\\s+I\\s+на\\s+(\\d+d\\d+|\\d+)\\s+раунд`, "iu"),
    scope: ["per", "int"], value: -10, label: "−10 к P и I" },
  { re: new RegExp(`штраф\\s+${D}10\\s+на\\s+тесты\\s+WS\\s+и\\s+BS\\s+на\\s+следующие\\s+(\\d+d\\d+|\\d+)\\s+Раунд`, "iu"),
    scope: ["ws", "bs"], value: -10, label: "−10 к WS и BS" },
  { re: new RegExp(`штраф\\s+${D}10\\s+ко\\s+всем\\s+тестам\\s+\\(кроме\\s+T\\)\\s+на\\s+(\\d+)\\s+Раунд`, "iu"),
    scope: "allExceptT", value: -10, label: "−10 ко всем тестам, кроме T" },
  { re: new RegExp(`Тесты\\s+с\\s+применением\\s+этой\\s+руки\\s+получают\\s+штраф\\s+${D}30\\s+на\\s+(\\d+)\\s+Раунд`, "iu"),
    scope: "arm", value: -30, label: "−30 тестам этой рукой" },
  { re: new RegExp(`штраф\\s+${D}5\\s+на\\s+все\\s+действия\\s+на\\s+(\\d+)\\s+Раунд`, "iu"),
    scope: "all", value: -5, label: "−5 на все действия" },
  { re: new RegExp(`На\\s+(\\d+)\\s+Раунд\\s+она\\s+не\\s+может\\s+говорить\\s+и\\s+получает\\s+штраф\\s+${D}20\\s+на\\s+все\\s+тесты\\s+BS\\s+и\\s+P`, "iu"),
    scope: ["bs", "per"], value: -20, label: "−20 к BS и P" },
  { re: new RegExp(`на\\s+(\\d+d\\d+|\\d+)\\s+Раундов\\s+получает\\s+штраф\\s+${D}10\\s+на\\s+все\\s+тесты\\s+WS\\s+и\\s+BS`, "iu"),
    scope: ["ws", "bs"], value: -10, label: "−10 к WS и BS" },
  { re: new RegExp(`на\\s+(\\d+d\\d+|\\d+)\\s+Раундов\\s+все\\s+тесты\\s+с\\s+использованием\\s+этой\\s+руки\\s+получают\\s+штраф\\s+${D}20`, "iu"),
    scope: "arm", value: -20, label: "−20 тестам этой рукой" },
  { re: new RegExp(`штраф\\s+${D}20\\s+на\\s+все\\s+тесты\\s+с\\s+использованием\\s+этой\\s+руки\\s+на\\s+1\\s+час`, "iu"),
    scope: "arm", value: -20, hours: 1, firstAidClears: true, label: "−20 тестам этой рукой (1 час или до Первой Помощи)" },
  { re: new RegExp(`штраф\\s+${D}20\\s+на\\s+все\\s+тесты\\s+P\\s+на\\s+(\\d+)\\s+Раунд`, "iu"),
    scope: ["per"], value: -20, label: "−20 к P" },
  { re: new RegExp(`На\\s+(\\d+)\\s+Раунд\\s+она\\s+получает\\s+штраф\\s+${D}10\\s+на\\s+все\\s+физические\\s+действия`, "iu"),
    scope: "physical", value: -10, label: "−10 на физические действия" }
];

/** Штрафы из текста крита: [{ label, value, scope, formula|null, hours|0, firstAidClears }]. */
export function parseCritPenalties(text) {
  const out = [];
  if (!text) return out;
  for (const row of CRIT_PENALTY_ROWS) {
    const m = row.re.exec(String(text));
    if (!m) continue;
    out.push({ label: row.label, value: row.value, scope: row.scope,
      formula: row.hours ? null : (m[1] ?? "1"), hours: row.hours ?? 0, firstAidClears: !!row.firstAidClears });
  }
  return out;
}

/** Действующие записи: срок по часам не вышел, Ходы не кончились. */
export function activeCritPenalties(actor, now = Number(globalThis.game?.time?.worldTime) || 0) {
  const list = actor?.getFlag?.("warhammer-dbc", CRIT_PENALTY_FLAG) ?? actor?.flags?.["warhammer-dbc"]?.[CRIT_PENALTY_FLAG];
  if (!Array.isArray(list)) return [];
  return list.filter(p => p && (p.until ? Number(p.until) > now : Number(p.turnsLeft) > 0));
}

/** Задевает ли запись этот тест. ctx — контекст теста (kind, char, weapon). */
export function critPenaltyApplies(p, ctx = {}, heldHand = null) {
  const ch = String(ctx.char ?? "").toLowerCase();
  if (Array.isArray(p.scope)) return p.scope.includes(ch);
  if (p.scope === "all") return true;
  if (p.scope === "allExceptT") return ch !== "t";
  if (p.scope === "physical") return ctx.kind === "attack" || PHYSICAL_CHARS.includes(ch);
  if (p.scope === "arm") {
    if (ctx.kind !== "attack" || !p.side) return false;
    const hand = heldHand ?? null;
    return hand === p.side || hand === "both";
  }
  return false;
}

/**
 * Сумма штрафов к этому тесту (≤ 0). Две записи с одной областью не
 * складываются в книге явно, но и не запрещены — складываем, как разные криты.
 */
export function critPenaltyTotal(actor, ctx = {}, heldHand = null, now) {
  return activeCritPenalties(actor, now).filter(p => critPenaltyApplies(p, ctx, heldHand))
    .reduce((s, p) => s + (Number(p.value) || 0), 0);
}

/** Конец своего Хода: счётчики Ходов −1, истёкшие уходят. null — менять нечего. */
export function critPenaltiesAfterTurn(list) {
  if (!Array.isArray(list) || !list.length) return null;
  let changed = false;
  const out = [];
  for (const p of list) {
    if (p?.until) { out.push(p); continue; }
    const left = (Number(p?.turnsLeft) || 0) - 1;
    changed = true;
    if (left > 0) out.push({ ...p, turnsLeft: left });
  }
  return changed ? out : null;
}
