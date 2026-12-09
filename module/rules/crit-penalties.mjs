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

import { placeboNow } from "./medic-chemistry.mjs";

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
    scope: "physical", value: -10, label: "−10 на физические действия" },
  // ── Скорость (core-14 п.8): не штраф к тесту, а SPD — читает
  // rules/character/movement.mjs (critSpdEffect). value 0: в Порог не идёт.
  { re: /SPD\s+уменьшена\s+вдвое\s+\(окр\.▼\)\s+на\s+(\d+d\d+|\d+)\s+час/iu, hoursFromMatch: true,
    scope: "spdHalf", value: 0, label: "SPD вдвое" },
  { re: /SPD\s+уменьшена\s+вдвое\s+\(окр\.▼\)\s+на\s+(\d+d\d+|\d+)\s+Раунд/iu,
    scope: "spdHalf", value: 0, label: "SPD вдвое" },
  { re: /SPD\s+уменьшена\s+вдвое\s+\(окр\.▼\),?\s+(?:до\s+получения\s+медпомощи|пока\s+она\s+не\s+получит\s+медицинского\s+ухода)/iu,
    untilHealed: true, scope: "spdHalf", value: 0, label: "SPD вдвое до медпомощи" },
  { re: /SPD\s+уменьшается\s+до\s+1,\s+пока\s+перелом\s+не\s+будет\s+вылечен/iu,
    untilHealed: true, careOnly: true, scope: "spdOne", value: 0, label: "SPD 1 до лечения перелома" },
  { re: /На\s+(\d+)\s+Раунд[^.]*уменьшает\s+SPD\s+на\s+1/iu,
    scope: "spdMinus1", value: 0, label: "SPD −1" },
  // ── Не штрафы к тестам (Разобрать core-14): читают свои места ──────────────
  // chemical/head/3: «На 1 Раунд она не может говорить» — Немота (rules/condition-mirrors.mjs).
  { re: /На\s+(\d+)\s+Раунд\s+она\s+не\s+может\s+говорить/iu,
    scope: "mute", value: 0, label: "Не может говорить" },
  // chemical/torso/3: «не может совершать Прицеливания и Концентрации на 1d5 Раундов» —
  // combat/aiming-action.mjs и combat/concentration-limit.mjs.
  { re: /не\s+может\s+совершать\s+Прицеливания\s+и\s+Концентрации\s+на\s+(\d+d\d+|\d+)\s+Раунд/iu,
    scope: "noAim", value: 0, label: "Без Прицеливания и Концентрации" },
  // chemical/leg/3: «считает весь обычный ландшафт Трудным и −20 на тесты настоящего» —
  // тот же оборот, что у Ослепления (combat/movement-terrain.mjs::effectiveTerrainInfo).
  { re: /На\s+(\d+d\d+|\d+)\s+Раунд[а-яё]*\s+она\s+считает\s+весь\s+обычный\s+ландшафт\s+Трудным/iu,
    scope: "allDifficult", value: 0, label: "Онемевшая нога: весь ландшафт Трудный" }
];

/** Записи, которые читают свои места, а не Порог тестов. */
export const CRIT_STATE_SCOPES = Object.freeze(["mute", "noAim", "allDifficult"]);

/** Действует ли сейчас запись крита этой области («mute», «noAim», «allDifficult»). */
export function critStateActive(actor, scope, now) {
  return activeCritPenalties(actor, now).some(p => p.scope === scope);
}

/** Области скорости — не тесты: critPenaltyApplies их не берёт. */
export const CRIT_SPD_SCOPES = Object.freeze(["spdHalf", "spdOne", "spdMinus1"]);

/** Штрафы из текста крита: [{ label, value, scope, formula|null, hours|0, firstAidClears }]. */
export function parseCritPenalties(text) {
  const out = [];
  if (!text) return out;
  for (const row of CRIT_PENALTY_ROWS) {
    const m = row.re.exec(String(text));
    if (!m) continue;
    out.push({ label: row.label, value: row.value, scope: row.scope,
      formula: (row.hours || row.untilHealed) ? null : (m[1] ?? "1"), hours: row.hours ?? 0,
      ...(row.hoursFromMatch ? { formula: null, hoursFormula: m[1] } : {}),
      ...(row.untilHealed ? { untilHealed: true } : {}),
      ...(row.careOnly ? { careOnly: true } : {}),
      firstAidClears: !!(row.firstAidClears || (row.untilHealed && !row.careOnly)) });
  }
  // chemical/leg/4: «На это время при совершении Натиска или Бега цель получает
  // 1 Усталости» — признак на той же записи SPD вдвое (core-14 п.8).
  if (/при\s+совершении\s+Натиска\s+или\s+Бега\s+цель\s+получает\s+1\s+Усталост/iu.test(String(text))) {
    const spd = out.find(p => p.scope === "spdHalf");
    if (spd) spd.runFatigue = true;
  }
  return out;
}

// ── «Только одно Полудействие в следующий Ход» (core-14 п.4) ──────────────────
// impact/torso/1, blast/head/1, energy/torso/1, blast/torso/6, energy/arm/5,
// energy/torso/4 — «в (свой) следующий Ход»; blast/leg/2 — «по одному
// Полудействию в свои следующие 1d5 Ходов». Флаг на акторе — сколько СВОИХ
// Ходов осталось с 1 ОД (не шоковый флаг: снятие Шока его не трогает).
export const CRIT_HALF_ACTION_FLAG = "critHalfActionTurns";

/** Сколько Ходов «по одному Полудействию»: формула ("1", "1d5") или null. */
export function parseCritHalfAction(text) {
  const t = String(text ?? "");
  const many = /по\s+одному\s+Полудействию\s+в\s+свои\s+следующие\s+(\d+d\d+|\d+)\s+Ход/iu.exec(t);
  if (many) return many[1];
  return /одно\s+Полудействие\s+в\s+(?:свой\s+)?следующий\s+Ход/iu.test(t) ? "1" : null;
}

// ── Запрет Бега и Натиска (core-14 п.6) ──────────────────────────────────────
// energy/leg/1: «не может совершать Бег или Натиск на 2 Раунда».
// chemical/leg/2: «тест на T+0, или в следующий Ход не может совершать Бег и
// Натиск. На 3+ Провала она также получает 1 Усталости» — кнопкой теста.
export const CRIT_NO_RUN_FLAG = "critNoRunTurns";

/** { turns, test } — запрет Бега/Натиска из текста крита или null. */
export function parseCritNoRun(text) {
  const t = String(text ?? "");
  const fixed = /не\s+может\s+совершать\s+Бег\s+или\s+Натиск\s+на\s+(\d+)\s+Раунд/iu.exec(t);
  if (fixed) return { turns: Number(fixed[1]), test: null };
  if (/тест\s+на\s+T\+0,\s+или\s+в\s+следующий\s+Ход\s+не\s+может\s+совершать\s+Бег\s+и\s+Натиск/iu.test(t))
    return { turns: 1, test: { char: "t", mod: 0, fatigueDof: 3 } };
  return null;
}

// ── «тест на T+10, или Ослепляется на Провалы Раундов» (core-14 п.7) ─────────
export function parseCritBlindTest(text) {
  return /тест\s+на\s+T\+10,?\s+или\s+Ослепля[а-яё]*\s+на\s+Провалы\s+Раунд/iu.test(String(text ?? ""))
    ? { char: "t", mod: 10 } : null;
}

// ── «лишают цель зрения и слуха на 1 Раунд» (core-14 п.5) ─────────────────────
export function parseCritSenseLoss(text) {
  const m = /лиша[а-яё]*\s+цель\s+зрения\s+и\s+слуха\s+на\s+(\d+)\s+Раунд/iu.exec(String(text ?? ""));
  return m ? Number(m[1]) : null;
}

// ── Брызги: «все в радиусе — A+0 или −10 к WS и BS на 1 Раунд» (core-14 п.3) ──
// impact/head/9 («в радиусе 4 м»), rending/head/10 («стоящих поблизости» —
// радиуса нет, берём 4 м как у соседней строки, подпись «по решению ГМа»),
// blast/torso/10 («в радиусе 1d10 метров»).
export function parseCritSplash(text) {
  const t = String(text ?? "");
  if (!/тест\s+на\s+A\+0/iu.test(t) || !/WS\s+и\s+BS\s+на\s+1\s+[Рр]аунд/u.test(t)) return null;
  const r = /в\s+радиусе\s+(\d+d\d+|\d+)\s+(?:м|метр)/iu.exec(t);
  return { radius: r ? r[1] : "4", gmRadius: !r };
}

/** Действующие записи: срок по часам не вышел, Ходы не кончились. */
export function activeCritPenalties(actor, now = Number(globalThis.game?.time?.worldTime) || 0) {
  const list = actor?.getFlag?.("warhammer-dbc", CRIT_PENALTY_FLAG) ?? actor?.flags?.["warhammer-dbc"]?.[CRIT_PENALTY_FLAG];
  if (!Array.isArray(list)) return [];
  // Плацебо (Талант Медика): иммунитет к уже полученным Критическим Эффектам, пока действует.
  if (list.length && placeboNow(actor)) return [];
  return list.filter(p => p && (p.untilHealed || (p.until ? Number(p.until) > now : Number(p.turnsLeft) > 0)));
}

/**
 * Действующий эффект скорости крита (core-14 п.8): { half, one, minus } —
 * SPD вдвое (окр.▼), SPD = 1, SPD −1. Несколько «вдвое» не складываются в
 * четверть: книга пишет одно и то же «уменьшена вдвое» у разных критов.
 */
export function critSpdEffect(actor, now) {
  const act = activeCritPenalties(actor, now).filter(p => CRIT_SPD_SCOPES.includes(p.scope));
  return {
    half: act.some(p => p.scope === "spdHalf"),
    one: act.some(p => p.scope === "spdOne"),
    minus: act.filter(p => p.scope === "spdMinus1").length,
    runFatigue: act.some(p => p.runFatigue)
  };
}

/** Задевает ли запись этот тест. ctx — контекст теста (kind, char, weapon). */
export function critPenaltyApplies(p, ctx = {}, heldHand = null) {
  const ch = String(ctx.char ?? "").toLowerCase();
  if (Array.isArray(p.scope)) return p.scope.includes(ch);
  if (p.scope === "all") return true;
  if (p.scope === "allExceptT") return ch !== "t";
  if (p.scope === "physical") return ctx.kind === "attack" || PHYSICAL_CHARS.includes(ch);
  if (p.scope === "arm") {
    const parry = ctx.kind === "parry" || ctx.skill === "parry";
    if ((ctx.kind !== "attack" && !parry) || !p.side) return false;
    // Рука не назначена (обычный случай) или двуручное — считаем «этой рукой»,
    // тем же правилом, что у потери руки (rules/limb-loss.mjs).
    const hand = heldHand ?? null;
    return !hand || hand === p.side || hand === "both";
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

/**
 * Конец Хода наложившего (книга, «Длительность Эффектов», wdbc-x1nz.2.84 —
 * тот же отсчёт, что у Состояний, combat/condition-ticks.mjs::sweepApplierTurnEnd):
 * запись с appliedBy снимается в конце Хода того, в чей Ход крит пришёл, когда
 * прошло её число Раундов. null — менять нечего.
 */
export function critPenaltiesApplierSweep(list, { endedId, round }) {
  if (!Array.isArray(list) || !list.length || !endedId) return null;
  let changed = false;
  const out = list.filter(p => {
    if (!p?.appliedBy || p.appliedBy !== endedId || p.until || p.untilHealed) return true;
    const done = (Number(round) || 0) >= (Number(p.appliedRound) || 0) + (Number(p.turnsLeft) || 0);
    if (done) changed = true;
    return !done;
  });
  return changed ? out : null;
}

/** Конец своего Хода: счётчики Ходов −1 (записи без наложившего), истёкшие уходят. null — менять нечего. */
export function critPenaltiesAfterTurn(list) {
  if (!Array.isArray(list) || !list.length) return null;
  let changed = false;
  const out = [];
  for (const p of list) {
    if (p?.until || p?.untilHealed || p?.appliedBy) { out.push(p); continue; }
    const left = (Number(p?.turnsLeft) || 0) - 1;
    changed = true;
    if (left > 0) out.push({ ...p, turnsLeft: left });
  }
  return changed ? out : null;
}
