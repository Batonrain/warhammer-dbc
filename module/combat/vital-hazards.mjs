// module/combat/vital-hazards.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Жажда, голод, недосыпание по часам Календаря (core-11 п.1.1). Арифметика
//  суток — rules/vital-hazards.mjs; здесь броски, урон и карточка.
//
//  Часы Состояний (combat/condition-clock.mjs, обработчик "vitalHazards"): за
//  отрезок времени собираются все наступившие сутки каждой потребности —
//  прыжок Календаря на неделю даёт одну карточку на потребность, а не семь.
//  Тесты катаются сами, как у радиации сцены (combat/radiation-scene.mjs):
//  провал сразу ложится уроном в Характеристики, Усталость — замком
//  (rules/fatigue-locks.mjs), который снимает «Поесть/Попить/Поспать».
//
//  Сон неполной длины — sleepWithHours (кнопка «Поспать» с выбором часов на
//  вкладке ТЕЛО верстает роль UI): 8 ч — полноценный сон; 6–7 ч — тест T+0
//  при пробуждении; меньше 6 ч — Усталость сном не снимается и запирается до
//  нормального сна.
// ════════════════════════════════════════════════════════════════════════════

import { vitalEvents, vitalFailDamage, sleepQuality, vitalStartDay } from "../rules/vital-hazards.mjs";
import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";
import { VITAL_TIME_FIELD, VITALS_MAP, vitalsCalendarOn } from "../constants/vitals.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { withRulesCache } from "../rules/collect.mjs";
import { sleepGraceDays } from "../rules/squat-traits.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { applyCharDamage } from "./char-damage.mjs";
import { addLockedFatigue, fatigueSleep, hasAstartesPhysiology, advanceRestClock } from "../sheets/tabs/conditions.mjs";
import { lockFatigueFields } from "../rules/fatigue-locks.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";

const SIGN = n => (n >= 0 ? `+${n}` : `${n}`);

/** Контекст порогов: T.b, Астартес, льгота без сна (Скват, Йигори). */
export function vitalHazardCtx(actor) {
  return {
    tb: Number(actor?.system?.characteristics?.t?.bonus) || 0,
    isAstartes: hasAstartesPhysiology(actor),
    sleepGraceDays: sleepGraceDays(actor)
  };
}

/** Какие потребности у актора вообще есть (Саркофаг Дредноута не ест и не пьёт). */
function activeVitalKeys(actor) {
  const keys = Object.keys(VITAL_TIME_FIELD);
  // Переработчик Питательных Веществ (стр. 237): еда и питьё не нужны — тот же итог.
  if (hasRuleFlag(actor, "sarcophagus.noFoodWaterAir") || hasRuleFlag(actor, "body.noFoodWater")) return keys.filter(k => k === "sleep");
  return keys;
}

/**
 * Один тест потребности: T+mod; провал — урон в Характеристики.
 * @returns {Promise<{line: string, rolls: Roll[], died: boolean}>}
 */
async function vitalTest(actor, key, ev) {
  const t = await rollConditionCharTest(actor, "t", ev.mod);
  const rolls = [t.roll];
  const head = `Сутки ${ev.day}: тест T${SIGN(ev.mod)} (<b>${t.eff}</b>): <b>${t.rv}</b>`;
  if (t.success) return { line: `${head} — <span class="roll-success">успех</span>`, rolls, died: false };
  const { deg } = testOutcome(t.rv, t.eff);
  const dmg = vitalFailDamage(key, deg);
  const roll = await new Roll(dmg.formula).evaluate();
  if (roll.dice?.length) rolls.push(roll);
  const parts = [];
  let died = false;
  for (const k of dmg.keys) {
    const r = await applyCharDamage(actor, k, roll.total, { portion: dmg.portion });
    if (r.applied) parts.push(`${CHARACTERISTICS[k]?.abbr ?? k} −${r.applied}`);
    if (r.died) { died = true; break; }
  }
  const what = parts.length ? parts.join(", ") : "урон не лёг (Характеристики на нуле)";
  return {
    line: `${head} — <span class="roll-failure">провал (${deg})</span>: ${esc(dmg.formula)} = <b>${roll.total}</b> → ${what}${died ? " — <b>умирает</b>" : ""}`,
    rolls, died
  };
}

/** Метка «последнее учтённое событие потребности» на акторе: { thirst: worldTime, … }. */
export const VITAL_EVENT_FLAG = "vitalEventAt";

/**
 * Старая метка «Попил/Поел/Выспался» (ревью core-11, тот же довод, что у
 * Гангрены в combat/condition-clock.mjs): порог потребности пройден ещё ДО
 * этого отрезка, а часы о нём ни разу не отчитались — значит, потребность
 * просто никто не отмечал (персонаж заведён давно, мир с Календарём без этой
 * механики). Догонять пропущенное не берёмся: первый же тик дал бы тест
 * T−280 и смерть. Отсчёт начинается заново — с начала отрезка.
 */
export function staleVitalMark(key, last, from, ctx, lastEventAt) {
  if (last == null) return false;
  const start = vitalStartDay(key, ctx);
  if (start == null) return false;
  const passedBefore = Number(from) - Number(last) >= start * SECONDS_PER_DAY;
  const tracked = Number(lastEventAt) > Number(last);
  return passedBefore && !tracked;
}

/** Настройка мира «Голод, жажда и сон по Календарю» (Сергей, К-11.1). */
export const VITAL_HAZARDS_SETTING = "vitalHazards";

/** Включены ли потребности по Календарю (нет настройки — включены, как в книге). */
export function vitalHazardsEnabled() {
  return vitalsCalendarOn();
}

/** Обработчик часов Состояний: сутки без еды, воды и сна за отрезок [from, to]. */
export async function vitalHazardsClock(actor, { from, to }) {
  if (actor?.type !== "character" || !actor.system?.vitals) return;
  if (!vitalHazardsEnabled()) return;
  // Один сбор правил на оба вопроса: такт времени идёт по всем акторам раз в пару секунд.
  const { ctx, keys } = withRulesCache(() => ({ ctx: vitalHazardCtx(actor), keys: activeVitalKeys(actor) }));
  const seen = actor.getFlag?.("warhammer-dbc", VITAL_EVENT_FLAG) ?? {};
  // Мёртвому потребности не нужны — ни карточек, ни отметок (QA прогон 27: пустая карточка «Сон»).
  if (actor.getFlag?.("warhammer-dbc", "deceased")) return;
  for (const key of keys) {
    const field = VITAL_TIME_FIELD[key];
    let last = actor.system.vitals?.[field];
    if (staleVitalMark(key, last, from, ctx, seen[key])) {
      await actor.update({ [`system.vitals.${field}`]: from });
      last = from;
    }
    const events = vitalEvents(key, last, { from, to }, ctx);
    if (!events.length) continue;
    await actor.update({ [`flags.warhammer-dbc.${VITAL_EVENT_FLAG}.${key}`]: events.at(-1).at });
    const lines = [];
    const rolls = [];
    let fatigue = 0;
    for (const ev of events) {
      if (actor.getFlag?.("warhammer-dbc", "deceased")) break;
      if (ev.fatigue) {
        const res = await addLockedFatigue(actor, key, 1);
        if (res?.locked) fatigue += res.locked;
      }
      const r = await vitalTest(actor, key, ev);
      lines.push(r.line);
      rolls.push(...r.rolls);
      if (r.died) break;
    }
    if (!lines.length && !fatigue) continue;   // умер в начале отрезка — карточке нечего сказать
    const meta = VITALS_MAP[key];
    const fatigueLine = fatigue
      ? `<div class="roll-threshold">😓 Усталость +${fatigue} — не снимается, пока не ${key === "thirst" ? "напьётся" : key === "hunger" ? "наестся" : "выспится"}; урон в Характеристики от этого тоже не лечится до тех пор.</div>`
      : "";
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warn", meta?.tone ?? "#d9a066")}${meta?.icon ?? ""} ${esc(meta?.label ?? key)} — ${esc(actor.name)}</div>
        ${fatigueLine}
        ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
      </div>`,
      rolls,
      sound: rolls.length ? CONFIG.sounds.dice : null
    }, game.settings.get("core", "rollMode")));
  }
}

/**
 * Сон заданной длины (книга, «Недосыпание»).
 * - полноценный (8 ч, у Астартес 3) — снимает Усталость и оба замка сна;
 * - 6–7 ч (у Астартес 2) — снимает Усталость, затем тест T+0 при
 *   пробуждении: провал — 1 Усталости, «которую нельзя снять отдыхом», и
 *   Провалы урона в W, «который нельзя вылечить, пока он не выспится хотя бы
 *   8 часов»;
 * - меньше — «не снимает Усталость сном и не может снимать Усталость
 *   отдыхом, пока не выспится хотя бы 6 часов»: вся Усталость уходит в замок
 *   сна, потребность не закрывается (сутки остаются бессонными).
 * @returns {Promise<"full"|"short"|"tooShort"|null>}
 */
export async function sleepWithHours(actor, hours) {
  if (!actor) return null;
  const h = Math.max(0, Number(hours) || 0);
  const isAstartes = hasAstartesPhysiology(actor);
  const q = sleepQuality(h, { isAstartes });
  if (q === "full") { await fatigueSleep(actor, { hours: h, full: true }); return q; }

  if (q === "short") {
    const { current, clockLine } = await fatigueSleep(actor, { hours: h, full: false, quiet: true });
    const t = await rollConditionCharTest(actor, "t", 0);
    const lines = [`Усталость снята (было: <b>${current}</b>).`,
      `Тест при пробуждении T+0 (<b>${t.eff}</b>): <b>${t.rv}</b> — ${t.success
        ? `<span class="roll-success">успех</span>` : `<span class="roll-failure">провал</span>`}`];
    const rolls = [t.roll];
    if (!t.success) {
      await addLockedFatigue(actor, "sleep", 1);
      const { deg } = testOutcome(t.rv, t.eff);
      const r = await applyCharDamage(actor, "wp", deg, { portion: { hours: 1, lock: "sleepW", source: "недосыпание" } });
      lines.push(`Проснулся с 1 Усталости (отдыхом не снимается) и <b>${r.applied}</b> урона в W — лечится, когда выспится 8 ч.`);
    }
    await postSleepCard(actor, `Короткий сон (${h} ч.)`, [...lines, clockLine], rolls);
    return q;
  }

  // Меньше 6 ч: сон Усталость не снимает и запирает её до нормального сна.
  const value = Math.max(0, Number(actor.system?.fatigue?.value) || 0);
  if (value) await actor.update({ "system.fatigue.value": 0, ...lockFatigueFields(actor, "sleep", value) });
  const clockLine = await advanceRestClock(h, actor);
  await postSleepCard(actor, `Слишком короткий сон (${h} ч.)`, [
    value ? `Усталость (<b>${value}</b>) сном не снимается и отдыхом тоже — пока не выспится хотя бы ${isAstartes ? 2 : 6} ч.`
      : "Усталости нет, но сон не засчитан: сутки остаются бессонными.",
    clockLine
  ], []);
  return q;
}

async function postSleepCard(actor, title, lines, rolls) {
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark", "#9a7fe0")}🌙 ${esc(actor.name)} — ${esc(title)}</div>
      ${lines.filter(Boolean).map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    </div>`,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : null
  }, game.settings.get("core", "rollMode")));
}

export { vitalStartDay };
