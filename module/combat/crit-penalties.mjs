// module/combat/crit-penalties.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кнопки временных штрафов крита и их срок (core-14 п.1–2). Разбор текста и
//  арифметика — rules/crit-penalties.mjs; чтение в Пороге теста —
//  rules/situational.mjs («🩸 Крит»).
// ════════════════════════════════════════════════════════════════════════════

import { parseCritPenalties, critPenaltiesAfterTurn, critPenaltiesApplierSweep, CRIT_PENALTY_FLAG, CRIT_HALF_ACTION_FLAG, CRIT_NO_RUN_FLAG,
  parseCritHalfAction, parseCritNoRun, parseCritBlindTest, parseCritSenseLoss, parseCritSplash } from "../rules/crit-penalties.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { sideOfLimb } from "../rules/limb-loss.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { combatOfActor } from "./actor-combat.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";

/** Кнопки штрафов по тексту крита; side — рука попадания ("rightArm"…) для «этой руки». */
/**
 * secondary — блок вторичного крита (остаток Разъедающего и т.п.) на той же карточке:
 * номера кнопок «раз на карточку» сдвинуты, чтобы не совпасть с основным блоком.
 */
export function critPenaltyButtonsHtml(text, actorUuid, limbSide = "", { secondary = false } = {}) {
  if (!actorUuid) return "";
  const list = parseCritPenalties(text);
  const extra = critExtraButtonsHtml(text, actorUuid, { secondary });
  if (!list.length) return extra;
  const side = sideOfLimb(limbSide) || "";
  const btns = list.map((p, i) => {
    const dur = p.untilHealed ? "" : p.hoursFormula ? ` (${esc(p.hoursFormula)} ч)` : p.hours ? ` (${p.hours} ч)` : ` (${esc(p.formula)} Р.)`;
    return `<button type="button" class="wh-crit-penalty-btn" data-actor-uuid="${esc(actorUuid)}" data-once="critPenalty${i + (secondary ? 6 : 0)}"
      data-penalty="${esc(JSON.stringify({ ...p, side }))}" title="Записать штраф на цель карточки">
      ${rollIcon("blood", "#c95b5b")} ${esc(p.label)}${dur}</button>`;
  }).join("");
  return `<div class="wh-crit-pills">${btns}</div>${extra}`;
}

let extraIdx = 0;
const btn = (actorUuid, kind, data, label, title) => `<button type="button" class="wh-crit-extra-btn" data-once="critExtra${extraIdx++}"
  data-actor-uuid="${esc(actorUuid)}" data-kind="${kind}" data-extra="${esc(JSON.stringify(data))}" title="${esc(title)}">${label}</button>`;

/** Прочие кнопки крита (core-14 п.3–7): Полудействие, запрет Бега, тесты, брызги. */
export function critExtraButtonsHtml(text, actorUuid, { secondary = false } = {}) {
  extraIdx = secondary ? 4 : 0;
  const out = [];
  const half = parseCritHalfAction(text);
  if (half) out.push(btn(actorUuid, "half", { formula: half }, `⏳ Только Полудействие (${esc(half)} Ход)`, "В следующие Ходы цели — 1 ОД"));
  const noRun = parseCritNoRun(text);
  if (noRun) out.push(btn(actorUuid, "noRun", noRun, noRun.test ? "🦵 Тест T+0: Бег и Натиск" : `🦵 Без Бега и Натиска (${noRun.turns} Р.)`, "Запрет Бега и Натиска"));
  const blind = parseCritBlindTest(text);
  if (blind) out.push(btn(actorUuid, "blindTest", blind, "👁 Тест T+10: Ослепление на Провалы Раундов", "Тест цели"));
  const senses = parseCritSenseLoss(text);
  if (senses) out.push(btn(actorUuid, "senses", { rounds: senses }, `🙈 Ослеплён и Оглох (${senses} Р.)`, "Одной кнопкой"));
  const splash = parseCritSplash(text);
  if (splash) out.push(btn(actorUuid, "splash", splash, `💦 Брызги: A+0 в радиусе ${esc(splash.radius)} м${splash.gmRadius ? " (по решению МИ)" : ""}`, "Все токены в радиусе от цели — тест A+0, провал −10 WS/BS на 1 Раунд"));
  return out.length ? `<div class="wh-crit-pills">${out.join("")}</div>` : "";
}

async function card(actor, line, rolls = []) {
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls,
    content: `<div class="wh-roll-result"><div class="roll-header">🩸 Крит — ${esc(actor.name)}</div><div class="roll-threshold">${line}</div></div>` }));
}

async function rollTest(actor, char, mod) {
  const base = Number(actor.system?.characteristics?.[char]?.total) || 0;
  const { collectTestMods } = await import("../rules/roll-mods.mjs");
  const mods = collectTestMods(actor, { kind: "skill", char });
  const roll = await new Roll("1d100").evaluate();
  const thr = base + (Number(mod) || 0) + (Number(mods?.total) || 0);
  const o = testOutcome(roll.total, thr);
  return { ...o, rv: roll.total, thr, roll };
}

/** Клик по прочей кнопке крита. */
export async function applyCritExtra(actor, kind, data) {
  if (!actor) return;
  if (kind === "half") {
    const r = await new Roll(String(data.formula || "1")).evaluate();
    const n = Math.max(1, r.total);
    const cur = Number(actor.getFlag(NS, CRIT_HALF_ACTION_FLAG)?.turns) || 0;
    await actor.setFlag(NS, CRIT_HALF_ACTION_FLAG, { turns: Math.max(cur, n), active: false });
    return card(actor, `Следующие <b>${n}</b> Ход(ов) — только одно Полудействие (1 ОД).`, r.dice?.length ? [r] : []);
  }
  if (kind === "noRun") {
    if (data.test) {
      const t = await rollTest(actor, data.test.char, data.test.mod);
      if (t.success) return card(actor, `Тест T+0 (<b>${t.thr}</b>): <b>${t.rv}</b> — <span class="roll-success">успех</span>.`, [t.roll]);
      await setNoRun(actor, 1);
      let extra = "";
      if (t.deg >= (data.test.fatigueDof || 3)) {
        const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
        await addFatigue(actor, 1, { external: true });
        extra = " и 1 Усталости (3+ Провала)";
      }
      return card(actor, `Тест T+0 (<b>${t.thr}</b>): <b>${t.rv}</b> — <span class="roll-failure">провал (${t.deg})</span>: в следующий Ход без Бега и Натиска${extra}.`, [t.roll]);
    }
    await setNoRun(actor, data.turns);
    return card(actor, `Без Бега и Натиска ${data.turns} Ход(а).`);
  }
  if (kind === "blindTest") {
    const t = await rollTest(actor, data.char, data.mod);
    if (t.success) return card(actor, `Тест T+10 (<b>${t.thr}</b>): <b>${t.rv}</b> — <span class="roll-success">успех</span>.`, [t.roll]);
    const { applyCritEffectPill } = await import("./crit-effect-parser.mjs");
    await applyCritEffectPill(actor, { key: "blinded", formula: String(t.deg) });
    return card(actor, `Тест T+10 (<b>${t.thr}</b>): <b>${t.rv}</b> — <span class="roll-failure">провал (${t.deg})</span>: Ослеплён на ${t.deg} Раунд(ов).`, [t.roll]);
  }
  if (kind === "senses") {
    const { applyCritEffectPill } = await import("./crit-effect-parser.mjs");
    await applyCritEffectPill(actor, { key: "blinded", formula: String(data.rounds) });
    await applyCritEffectPill(actor, { key: "deafened", formula: String(data.rounds) });
    return;
  }
  if (kind === "splash") return critSplash(actor, data);
}

async function setNoRun(actor, turns) {
  const cur = Number(actor.getFlag(NS, CRIT_NO_RUN_FLAG)?.turns) || 0;
  await actor.setFlag(NS, CRIT_NO_RUN_FLAG, { turns: Math.max(cur, Number(turns) || 1), active: false });
}

/** Бег или Натиск при «SPD вдвое» chemical/leg/4 — +1 Усталости (core-14 п.8). */
export async function critRunFatigue(actor) {
  const { critSpdEffect } = await import("../rules/crit-penalties.mjs");
  if (!critSpdEffect(actor).runFatigue) return false;
  const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
  await addFatigue(actor, 1);
  await card(actor, "Бег или Натиск с обожжённой ногой: <b>+1 Усталости</b>.");
  return true;
}

/** Запрет Бега/Натиска крита: строка-причина или "". */
export function critNoRunBan(actor) {
  return (Number(actor?.getFlag?.(NS, CRIT_NO_RUN_FLAG)?.turns) || 0) > 0
    ? "Крит: Бег и Натиск сейчас недоступны." : "";
}

/** Брызги: токены в радиусе от цели — тест A+0, провал −10 WS/BS на 1 Раунд. Только ГМ (пишет чужим). */
async function critSplash(actor, { radius }) {
  if (!game.user?.isGM) return ui.notifications.warn("Брызги разыгрывает МИ: тесты и штрафы пишутся чужим персонажам.");
  const r = await new Roll(String(radius || "4")).evaluate();
  const center = actor.getActiveTokens?.()?.[0];
  if (!center) return ui.notifications.warn("Токен цели не найден на сцене.");
  const grid = canvas.scene?.grid ?? { size: 100, distance: 1 };
  const px = r.total * grid.size / grid.distance;
  const lines = [];
  for (const t of canvas.tokens?.placeables ?? []) {
    if (!t.actor || t === center || t.actor === actor) continue;
    const d = Math.hypot(t.center.x - center.center.x, t.center.y - center.center.y);
    if (d > px) continue;
    const test = await rollTest(t.actor, "ag", 0);
    const inCombat = !!combatOfActor(t.actor);
    if (!test.success && inCombat) await applyCritPenalty(t.actor, { label: "−10 к WS и BS (брызги)", value: -10, scope: ["ws", "bs"], formula: "1" }, { quiet: true });
    lines.push(`${esc(t.actor.name)}: A+0 (${test.thr}) — ${test.rv} ${test.success ? "успех"
      : inCombat ? "<b>провал</b> → −10 WS/BS на 1 Раунд" : "<b>провал</b> (не в бою — −10 WS/BS на 1 Раунд по решению МИ)"}`);
  }
  return card(actor, `Брызги в радиусе <b>${r.total}</b> м:<br/>${lines.join("<br/>") || "никого рядом"}`, r.dice?.length ? [r] : []);
}

/** Начало Хода носителя: «только Полудействие» — 1 ОД; запрет Бега включён на этот Ход. */
export async function critTurnStart(actor) {
  const half = actor?.getFlag?.(NS, CRIT_HALF_ACTION_FLAG);
  // Само ограничение в 1 ОД — в action-economy.mjs::resetActionEconomy (apMaxBase,
  // как у Шока «ошеломлён»): там же долг ОД и поддержание психосил.
  if (Number(half?.turns) > 0 && !half.active) await actor.setFlag(NS, CRIT_HALF_ACTION_FLAG, { ...half, active: true });
  const noRun = actor?.getFlag?.(NS, CRIT_NO_RUN_FLAG);
  if (Number(noRun?.turns) > 0 && !noRun.active) await actor.setFlag(NS, CRIT_NO_RUN_FLAG, { ...noRun, active: true });
}

/** Счётчик флага Хода: −1 в конце Хода, если Ход начался с ним. */
async function tickTurnFlag(actor, key) {
  const f = actor?.getFlag?.(NS, key);
  if (!f?.active) return;
  const left = (Number(f.turns) || 0) - 1;
  await actor.setFlag(NS, key, left > 0 ? { turns: left, active: false } : { turns: 0, active: false });
}

/** Клик: бросить срок (если кубик) и записать штраф на актора. */
export async function applyCritPenalty(actor, p, { quiet = false } = {}) {
  if (!actor || !p) return null;
  let turns = 0, roll = null, hours = Number(p.hours) || 0;
  if (p.hoursFormula) {
    roll = await new Roll(String(p.hoursFormula)).evaluate();
    hours = Math.max(1, roll.total);
  } else if (!hours && !p.untilHealed) {
    roll = await new Roll(String(p.formula || "1")).evaluate();
    turns = Math.max(1, roll.total);
  }
  const now = Number(game.time?.worldTime) || 0;
  const combat = turns ? combatOfActor(actor) : null;
  const entry = {
    id: foundry.utils.randomID?.() ?? String(Date.now()),
    label: p.label, value: Number(p.value) || 0, scope: p.scope, side: p.side || "",
    turnsLeft: turns, until: hours ? now + hours * 3600 : 0, firstAidClears: !!p.firstAidClears,
    ...(p.untilHealed ? { untilHealed: true } : {}),
    ...(p.runFatigue ? { runFatigue: true } : {}),
    ...(p.careOnly ? { careOnly: true } : {}),
    // Срок в Раундах — до конца Хода того, в чей Ход крит пришёл (правило проекта).
    ...(combat?.combatant?.id ? { appliedBy: combat.combatant.id, appliedRound: Number(combat.round) || 0 } : {})
  };
  const list = [...(actor.getFlag(NS, CRIT_PENALTY_FLAG) ?? []), entry];
  await actor.setFlag(NS, CRIT_PENALTY_FLAG, list);
  if (quiet) return entry;
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: roll && roll.dice?.length ? [roll] : [],
    content: `<div class="wh-roll-result"><div class="roll-header">🩸 Крит — ${esc(actor.name)}</div>
      <div class="roll-threshold">${esc(p.label)}: ${p.untilHealed ? (p.careOnly ? "до лечения (снимает Мед. уход)" : "до медпомощи (Первая Помощь снимает)")
        : hours ? `${hours} ч${p.firstAidClears ? " (или до Первой Помощи)" : ""}` : `${turns} Ход(ов) — снимется сам`}.</div></div>` }));
  return entry;
}

/** Конец Хода endedId: у всех участников боя снять записи, наложенные в Ходы endedId и истёкшие. */
export async function critPenaltyApplierSweep(combat, endedId) {
  if (!combat || !endedId) return;
  const round = combat.previous?.round ?? combat.round;
  const seen = new Set();
  for (const c of combat.combatants ?? []) {
    const a = c.actor;
    if (!a || seen.has(a)) continue;
    seen.add(a);
    const next = critPenaltiesApplierSweep(a.getFlag?.(NS, CRIT_PENALTY_FLAG), { endedId, round });
    if (next && a.isOwner) await a.setFlag(NS, CRIT_PENALTY_FLAG, next);
  }
}

/** Конец Хода носителя: счётчики Ходов −1, истёкшие сняты. */
export async function critPenaltyTurnEnd(actor) {
  const next = critPenaltiesAfterTurn(actor?.getFlag?.(NS, CRIT_PENALTY_FLAG));
  if (next) await actor.setFlag(NS, CRIT_PENALTY_FLAG, next);
  await tickTurnFlag(actor, CRIT_HALF_ACTION_FLAG);
  await tickTurnFlag(actor, CRIT_NO_RUN_FLAG);
}

/**
 * Конец боя: сроки «в Раундах/Ходах» без боя не тикают — снимаем их, чтобы
 * штраф прошлого боя не пережил его (справка Аудита core-14, «Риски»). Сроки в
 * часах и «до медпомощи» остаются.
 */
export async function critPenaltyCombatEnd(actor) {
  if (!actor?.getFlag) return;
  const list = actor.getFlag(NS, CRIT_PENALTY_FLAG);
  if (Array.isArray(list) && list.some(p => !p?.until && !p?.untilHealed))
    await actor.setFlag(NS, CRIT_PENALTY_FLAG, list.filter(p => p?.until || p?.untilHealed));
  for (const k of [CRIT_HALF_ACTION_FLAG, CRIT_NO_RUN_FLAG])
    if (Number(actor.getFlag(NS, k)?.turns) > 0) await actor.setFlag(NS, k, { turns: 0, active: false });
}

/** Часы Календаря: записи «на N часов», чей срок вышел к to, снимаются. */
export async function critPenaltyHoursClock(actor, { to } = {}) {
  const list = actor?.getFlag?.(NS, CRIT_PENALTY_FLAG);
  if (!Array.isArray(list)) return;
  const now = Number(to) || 0;
  const next = list.filter(p => !(p?.until && Number(p.until) <= now));
  if (next.length !== list.length) await actor.setFlag(NS, CRIT_PENALTY_FLAG, next);
}

// ── Для листа (UI): список действующих и снятие одной записи ──────────────────
// Особые id: "critHalf" — «только Полудействие», "critNoRun" — запрет Бега/Натиска.
export const CRIT_HALF_ROW_ID = "critHalf";
export const CRIT_NO_RUN_ROW_ID = "critNoRun";

/**
 * Строки для листа: [{ id, label, duration }] — действующие штрафы крита и
 * два флага Хода. duration — подпись срока («2 Р.», «до 14:00», «до медпомощи»).
 */
export function critPenaltyRows(actor, now = Number(game?.time?.worldTime) || 0) {
  const rows = [];
  for (const p of actor?.getFlag?.(NS, CRIT_PENALTY_FLAG) ?? []) {
    if (!p) continue;
    const live = p.untilHealed || (p.until ? Number(p.until) > now : Number(p.turnsLeft) > 0);
    if (!live) continue;
    const duration = p.untilHealed ? (p.careOnly ? "до лечения" : "до медпомощи")
      : p.until ? `ещё ${Math.max(1, Math.ceil((Number(p.until) - now) / 3600))} ч` : `${p.turnsLeft} Р.`;
    rows.push({ id: p.id, label: p.label, duration });
  }
  const half = actor?.getFlag?.(NS, CRIT_HALF_ACTION_FLAG);
  if (Number(half?.turns) > 0) rows.push({ id: CRIT_HALF_ROW_ID, label: "Только одно Полудействие", duration: `${half.turns} Ход.` });
  const noRun = actor?.getFlag?.(NS, CRIT_NO_RUN_FLAG);
  if (Number(noRun?.turns) > 0) rows.push({ id: CRIT_NO_RUN_ROW_ID, label: "Без Бега и Натиска", duration: `${noRun.turns} Ход.` });
  return rows;
}

/**
 * Снять одну запись (кнопка ✕ на листе, ГМ или владелец): id штрафа из
 * critPenaltyRows или особый id флага Хода. Возвращает true, если что-то снято.
 */
export async function removeCritPenalty(actor, id) {
  if (!actor?.setFlag || !id) return false;
  if (id === CRIT_HALF_ROW_ID || id === CRIT_NO_RUN_ROW_ID) {
    const key = id === CRIT_HALF_ROW_ID ? CRIT_HALF_ACTION_FLAG : CRIT_NO_RUN_FLAG;
    if (!(Number(actor.getFlag(NS, key)?.turns) > 0)) return false;
    await actor.setFlag(NS, key, { turns: 0, active: false });
    return true;
  }
  const list = actor.getFlag(NS, CRIT_PENALTY_FLAG);
  if (!Array.isArray(list) || !list.some(p => p?.id === id)) return false;
  await actor.setFlag(NS, CRIT_PENALTY_FLAG, list.filter(p => p?.id !== id));
  return true;
}

/** Какие записи снимает лечение: Первая Помощь — «или до Первой Помощи»; Мед. уход — всё «до медпомощи». */
export function critHealKeeps(list, scope) {
  if (!Array.isArray(list)) return null;
  const clears = p => scope === "care" ? !!(p?.firstAidClears || p?.untilHealed) : !!p?.firstAidClears;
  return list.some(clears) ? list.filter(p => !clears(p)) : null;
}

/** Записать снятие (владелец/ГМ; по сокету — ГМ, gm-relay op «critHeal»). */
export async function performCritHeal(actor, scope) {
  const next = critHealKeeps(actor?.getFlag?.(NS, CRIT_PENALTY_FLAG), scope);
  if (next) await actor.setFlag(NS, CRIT_PENALTY_FLAG, next);
  return !!next;
}

/**
 * Первая Помощь (scope "firstAid") или Мед. уход ("care") сняли штрафы крита.
 * Медик часто не владеет пациентом (ревью core-14): тогда — через ГМа, без
 * ошибки посреди лечения.
 */
export async function critPenaltyFirstAid(actor, scope = "firstAid", medic = null) {
  if (!critHealKeeps(actor?.getFlag?.(NS, CRIT_PENALTY_FLAG), scope)) return false;
  const { writeToTarget } = await import("./gm-relay.mjs");
  return writeToTarget(actor, { kind: "critHeal", scope }, medic ?? actor).catch(e => { console.warn("Warhammer DBC | снятие штрафа крита:", e); return false; });
}
