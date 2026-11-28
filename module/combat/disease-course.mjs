// module/combat/disease-course.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Течение болезни по часам Календаря и лечение (core-11 п.2). Арифметика —
//  rules/disease-course.mjs, поля — module/data/item/disease.mjs.
//
//  Часы Состояний (combat/condition-clock.mjs, обработчик "diseaseCourse"):
//  - у включённой болезни без метки заражения метка ставится сама (начало
//    отрезка), у болезни со сроком бросается срок (cureDays);
//  - тесты по часам («каждые 3 часа… Т+0, или…», «утром каждого дня… 1d5
//    урона в Т») катаются сами, как у радиации сцены: одна карточка на
//    болезнь за отрезок — прыжок Календаря на неделю не засыпает чат;
//  - срок вышел — болезнь прошла сама.
//
//  Лечение — applyDiseaseCure (sheets/tabs/healing.mjs) зовёт
//  diseaseCureResult: Успехи копятся в банк или сокращают срок, банк набран —
//  болезнь снята.
//
//  Излечение (cureDisease): предмет болезни удаляется с листа, запертый ею
//  урон в Характеристики снова восстанавливается, её неснимаемая Усталость
//  уходит вместе с ней (живой замок, rules/fatigue-locks.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { diseaseTicks, diseaseDamageKeys, diseaseDamageFormula, cureByTimeDue, cureStep,
  diseaseLockKey } from "../rules/disease-course.mjs";
import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";
import { releaseFatigueLockFields } from "../rules/fatigue-locks.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { applyCharDamage } from "./char-damage.mjs";
import { applyWoundLoss } from "../rules/wounds.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";

const ICON = () => rollIcon("skull", "#9fd08a");
const SIGN = n => (n >= 0 ? `+${n}` : `${n}`);

/** Болезни актора, которые сейчас действуют (включены и не погашены иммунитетом). */
export function activeDiseases(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "disease" && i.system?.active && isItemActive(i));
}

/** Первичная метка заражения и срок «пройдёт сама». */
export async function ensureCourseStart(item, at) {
  const sys = item.system ?? {};
  const patch = {};
  const infectedAt = Number(sys.infectedAt) || at;
  if (!Number(sys.infectedAt)) patch["system.infectedAt"] = infectedAt;
  let rolled = null;
  if (sys.cureMode === "days" && sys.cureDays && !Number(sys.cureEndsAt)) {
    const roll = await new Roll(String(sys.cureDays)).evaluate();
    rolled = roll.total;
    patch["system.cureEndsAt"] = infectedAt + Math.max(0, rolled) * SECONDS_PER_DAY;
  }
  if (Object.keys(patch).length) await item.update(patch);
  return { infectedAt, rolled };
}

/**
 * Урон одного тика.
 * @returns {Promise<{text: string, died: boolean}>}
 */
async function tickDamage(actor, item, test, dof, rolls) {
  const formula = diseaseDamageFormula(test, dof);
  const roll = await new Roll(formula).evaluate();
  if (roll.dice?.length) rolls.push(roll);
  const keys = diseaseDamageKeys(test);
  if (keys[0] === "wounds") {
    // Чума Неверия: «Провалы непоглощаемого R урона в торс. Он игнорирует
    // Критические Эффекты от этого урона, кроме смерти» — крит не катается.
    const loss = await applyWoundLoss(actor, roll.total);
    return { text: `${esc(formula)} = <b>${roll.total}</b> непоглощаемого урона в торс: Раны ${loss.currentWounds} → ${loss.newWounds}${loss.gotCritical ? ` (крит. ${loss.newCritical} — Критические Эффекты не действуют, кроме смерти)` : ""}`, died: false };
  }
  const portion = test.locked ? { hours: 1, lock: diseaseLockKey(item), source: item.name } : null;
  const parts = [];
  let died = false;
  for (const k of keys) {
    const r = await applyCharDamage(actor, k, roll.total, { portion, cause: "disease" });
    if (r.applied) parts.push(`${CHARACTERISTICS[k]?.abbr ?? k} −${r.applied}`);
    if (r.died) { died = true; break; }
  }
  return { text: `${esc(formula)} = <b>${roll.total}</b> → ${parts.join(", ") || "урон не лёг"}${test.locked ? " (не восстанавливается, пока болезнь не излечена)" : ""}${died ? " — <b>умирает</b>" : ""}`, died };
}

/** Обработчик часов Состояний: тесты и сроки болезней за отрезок [from, to]. */
export async function diseaseCourseClock(actor, { from, to }) {
  for (const item of activeDiseases(actor)) {
    if (actor.getFlag?.("warhammer-dbc", "deceased")) return;
    const { infectedAt, rolled } = await ensureCourseStart(item, from);
    const lines = [];
    const rolls = [];
    if (rolled != null) lines.push(`Пройдёт сама через <b>${rolled}</b> сут. (${esc(item.system.cureDays)}).`);
    let died = false;
    for (const test of item.system?.periodicTests ?? []) {
      for (const at of diseaseTicks(test, infectedAt, { from, to })) {
        if (died) break;
        const label = test.label ? `${esc(test.label)}: ` : "";
        if (test.char) {
          const t = await rollConditionCharTest(actor, test.char, test.mod);
          rolls.push(t.roll);
          const head = `${label}тест ${esc(CHARACTERISTICS[test.char]?.abbr ?? test.char)}${SIGN(Number(test.mod) || 0)} (<b>${t.eff}</b>): <b>${t.rv}</b>`;
          if (t.success) { lines.push(`${head} — <span class="roll-success">успех</span>`); continue; }
          const { deg } = testOutcome(t.rv, t.eff);
          const d = await tickDamage(actor, item, test, deg, rolls);
          lines.push(`${head} — <span class="roll-failure">провал (${deg})</span>: ${d.text}`);
          died = d.died;
        } else {
          const d = await tickDamage(actor, item, test, 1, rolls);
          lines.push(`${label}${d.text}`);
          died = d.died;
        }
        void at;
      }
    }
    if (!died && cureByTimeDue(item.system, to)) {
      await cureDisease(actor, item, "срок вышел — болезнь прошла сама");
      continue;
    }
    if (!lines.length) continue;
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${ICON()}🦠 ${esc(item.name)} — ${esc(actor.name)}</div>
        ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
      </div>`,
      rolls,
      sound: rolls.length ? CONFIG.sounds.dice : null
    }, game.settings.get("core", "rollMode")));
  }
}

/**
 * Излечение: болезнь снята с листа, запертый ею урон снова восстанавливается.
 * @param {string} why подпись для карточки
 */
export async function cureDisease(actor, item, why) {
  if (!actor || !item) return;
  const { patch } = releaseFatigueLockFields(actor, diseaseLockKey(item), game.time?.worldTime ?? 0);
  if (Object.keys(patch).length) await actor.update(patch);
  const name = item.name;
  await item.delete();
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark", "#4dffa6")}${esc(actor.name)} — излечён: ${esc(name)}</div>
      <div class="roll-outcome"><span class="roll-success">${esc(why)}</span></div>
    </div>`
  }, game.settings.get("core", "rollMode")));
}

/**
 * Итог теста лечения по болезни (зовёт sheets/tabs/healing.mjs::applyDiseaseCure).
 * @returns {Promise<string|null>} строка для карточки лечения; null — у болезни нет банка/срока
 */
export async function diseaseCureResult(patient, disease, { success, deg }) {
  if (!disease?.system?.cureMode) return null;
  const now = game.time?.worldTime ?? 0;
  // Тест лечения раньше первого тика Календаря: срок «пройдёт сама» ещё не
  // брошен — бросить сейчас, иначе Успехи пропали бы (ревью core-11).
  await ensureCourseStart(disease, now);
  const sys = disease.system ?? {};
  const step = cureStep(sys, { success, deg }, now);
  await disease.update(step.patch);
  if (sys.cureMode === "bank") {
    if (step.cured) { await cureDisease(patient, disease, `набрано ${step.progress} из ${step.need} Успехов лечения`); return `Банк Успехов: <b>${step.progress}/${step.need}</b> — болезнь излечена.`; }
    return `Банк Успехов: <b>${step.progress}/${step.need}</b>${sys.cureEveryHours ? ` · следующий тест не раньше чем через ${sys.cureEveryHours} ч` : ""}.`;
  }
  if (step.daysCut) {
    if (step.cured) { await cureDisease(patient, disease, "лечение сократило срок до нуля"); return "Срок болезни сокращён до нуля — излечена."; }
    const left = Math.max(0, Math.ceil((Number(step.patch["system.cureEndsAt"]) - now) / SECONDS_PER_DAY));
    return `Срок болезни сокращён на <b>${step.daysCut}</b> дн. — осталось ~${left} сут.`;
  }
  return null;
}
