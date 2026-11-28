// module/combat/crit-penalties.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кнопки временных штрафов крита и их срок (core-14 п.1–2). Разбор текста и
//  арифметика — rules/crit-penalties.mjs; чтение в Пороге теста —
//  rules/situational.mjs («🩸 Крит»).
// ════════════════════════════════════════════════════════════════════════════

import { parseCritPenalties, critPenaltiesAfterTurn, CRIT_PENALTY_FLAG } from "../rules/crit-penalties.mjs";
import { sideOfLimb } from "../rules/limb-loss.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";

const NS = "warhammer-dbc";

/** Кнопки штрафов по тексту крита; side — рука попадания ("rightArm"…) для «этой руки». */
export function critPenaltyButtonsHtml(text, actorUuid, limbSide = "") {
  const list = parseCritPenalties(text);
  if (!list.length || !actorUuid) return "";
  const side = sideOfLimb(limbSide) || "";
  const btns = list.map(p => {
    const dur = p.hours ? ` (${p.hours} ч)` : ` (${esc(p.formula)} Р.)`;
    return `<button type="button" class="wh-crit-penalty-btn" data-actor-uuid="${esc(actorUuid)}"
      data-penalty="${esc(JSON.stringify({ ...p, side }))}" title="Записать штраф на цель карточки">
      ${rollIcon("blood", "#c95b5b")} ${esc(p.label)}${dur}</button>`;
  }).join("");
  return `<div class="wh-crit-pills">${btns}</div>`;
}

/** Клик: бросить срок (если кубик) и записать штраф на актора. */
export async function applyCritPenalty(actor, p) {
  if (!actor || !p) return null;
  let turns = 0, roll = null;
  if (!p.hours) {
    roll = await new Roll(String(p.formula || "1")).evaluate();
    turns = Math.max(1, roll.total);
  }
  const now = Number(game.time?.worldTime) || 0;
  const entry = {
    id: foundry.utils.randomID?.() ?? String(Date.now()),
    label: p.label, value: Number(p.value) || 0, scope: p.scope, side: p.side || "",
    turnsLeft: turns, until: p.hours ? now + p.hours * 3600 : 0, firstAidClears: !!p.firstAidClears
  };
  const list = [...(actor.getFlag(NS, CRIT_PENALTY_FLAG) ?? []), entry];
  await actor.setFlag(NS, CRIT_PENALTY_FLAG, list);
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: roll && roll.dice?.length ? [roll] : [],
    content: `<div class="wh-roll-result"><div class="roll-header">🩸 Крит — ${esc(actor.name)}</div>
      <div class="roll-threshold">${esc(p.label)}: ${p.hours ? `${p.hours} ч (или до Первой Помощи)` : `${turns} Ход(ов) — снимется сам`}.</div></div>` });
  return entry;
}

/** Конец Хода носителя: счётчики Ходов −1, истёкшие сняты. */
export async function critPenaltyTurnEnd(actor) {
  const next = critPenaltiesAfterTurn(actor?.getFlag?.(NS, CRIT_PENALTY_FLAG));
  if (next) await actor.setFlag(NS, CRIT_PENALTY_FLAG, next);
}

/** Первая Помощь снимает штрафы «или пока не получит Первую Помощь». */
export async function critPenaltyFirstAid(actor) {
  const list = actor?.getFlag?.(NS, CRIT_PENALTY_FLAG);
  if (!Array.isArray(list) || !list.some(p => p?.firstAidClears)) return;
  await actor.setFlag(NS, CRIT_PENALTY_FLAG, list.filter(p => !p?.firstAidClears));
}
