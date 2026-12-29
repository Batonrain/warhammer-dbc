// module/rules/rule-gate.mjs
// Настройка мира «Строгость правил» (фидбек игроков 27.12, п. 4; решение Сергея 27.12.2026).
// Одна «дверь» для запретов правил: Строго — отказ, как раньше; Предупреждать — «Всё равно?»;
// Только подсказка — сразу. Обход правила оставляет строку в чате, чтобы МИ видел, где правило обошли.
// Этап 1 — ОД, Реакции, Состояния (action-economy.mjs) и лимит Атак (attack-limit.mjs).
// Технически невозможное (нет цели, нет прав, нет МИ) сюда не идёт никогда.

import { esc } from "../helpers/utils.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

export const RULE_STRICTNESS_SETTING = "ruleStrictness";
export const RULE_STRICTNESS_CHOICES = {
  strict: "Строго — правило запрещает действие (как в книге)",
  warn: "Предупреждать — спросить «Всё равно?», обход пометить в чате",
  hint: "Только подсказка — действие идёт сразу, пометка в чате"
};

/** Режим из настройки мира; сбой чтения или неизвестное значение — «Строго». */
export function ruleStrictness() {
  let v;
  try { v = globalThis.game?.settings?.get("warhammer-dbc", RULE_STRICTNESS_SETTING); } catch { v = undefined; }
  return v in RULE_STRICTNESS_CHOICES ? v : "strict";
}

/** Мягкий режим: запрет правила не гасит кнопку заранее — решает ruleGate при клике. */
export function rulesSoft() { return ruleStrictness() !== "strict"; }

// Отложенные пометки: окно спросило, но действие ещё может сорваться (лимит Атак — до броска атаки).
const pendingNotes = new WeakMap();

/**
 * Правило против действия (reason — причина без «⚠️» и точки). true — действие идёт (пометка уже в
 * чате), false — отказ: вызывающая сторона показывает свой отказ, как в строгом режиме.
 * defer — пометку не писать сразу, а оставить до flushRuleNote (действие ещё может сорваться).
 */
export async function ruleGate(actor, reason, { defer = false } = {}) {
  const mode = ruleStrictness();
  if (mode === "strict") return false;
  const who = esc(actor?.name ?? "Персонаж");
  if (mode === "warn") {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Правило против" },
      content: `<p><b>${who}</b>: ${esc(reason)}.</p><p>Всё равно сделать?</p>`
    });
    if (!ok) return false;
  }
  if (defer && actor) pendingNotes.set(actor, reason);
  else await postRuleNote(actor, reason);
  return true;
}

/** Действие состоялось — записать отложенную пометку. */
export async function flushRuleNote(actor) {
  const reason = actor ? pendingNotes.get(actor) : undefined;
  if (reason === undefined) return;
  pendingNotes.delete(actor);
  await postRuleNote(actor, reason);
}

/** Новая попытка — прежняя отложенная пометка сорвавшегося действия не нужна. */
export function dropRuleNote(actor) { if (actor) pendingNotes.delete(actor); }

// Режим броска — как у карточек: МИ за скрытого врага в приватном режиме не раскрывает его игрокам.
async function postRuleNote(actor, reason) {
  const data = {
    speaker: ChatMessage.getSpeaker?.({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-outcome">⚠️ Сделано вопреки правилу: <b>${esc(actor?.name ?? "Персонаж")}</b> — ${esc(reason)}.</div></div>`
  };
  await ChatMessage.create(rollModeData(data));
}
