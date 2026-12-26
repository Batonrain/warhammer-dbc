// module/combat/undying.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Undying / Неумирающий (Черта, core-12-m п.9).
//
//  Текст Черты: «При Критическом Эффекте Смерти не умирает сразу — остаётся
//  без сознания 1d5 Раундов, но если его отрицательные Раны тем временем
//  доходят до −7 или ниже, умирание прекращается и он приходит в себя».
//  «Доходят до −7» читаем как «лечение поднимает отрицательные Раны до −7»:
//  Критический урон (system.wounds.critical) — 7 или меньше. Обратное чтение
//  («ещё глубже в минус — и он оживает») смысла не имеет.
//
//  Как устроено:
//   • кнопка «Констатировать смерть» у носителя Черты не убивает, а ставит
//     «умирание»: Без сознания и флаг undyingDying { turns } (1d5);
//   • конец каждого своего Хода: Крит. урон ≤ 7 — приходит в себя; иначе
//     счётчик −1, на нуле — смерть (setDeceased);
//   • вне боя Раундов нет — карточка с кнопкой «Проверить умирание» (ГМ).
//  Не автоматизировано (стол): лечение Regeneration и Бесчестием из
//  отрицательных Ран выше 0 во время умирания.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
export const UNDYING_FLAG = "undyingDying";
/** Порог «пришёл в себя»: отрицательные Раны −7 и выше. */
export const UNDYING_RECOVER_AT = 7;

export function hasUndying(actor) {
  return hasAbility(actor, "trait.undying", "Undying", "trait");
}

/** Исход проверки умирания: "recover" | "die" | "wait" (чистая функция). */
export function undyingVerdict({ critical, turnsLeft }) {
  if ((Number(critical) || 0) <= UNDYING_RECOVER_AT) return "recover";
  return (Number(turnsLeft) || 0) <= 0 ? "die" : "wait";
}

async function card(actor, line) {
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("skull", "#9b59b6")}Неумирающий — ${esc(actor.name)}</div><div class="roll-threshold">${line}</div></div>` });
}

/** Вместо смерти от Крита: Без сознания на 1d5 Раундов. */
export async function startUndyingDeath(actor) {
  const roll = await new Roll("1d5").evaluate();
  const turns = Math.max(1, roll.total);
  const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
  await actor.update({ ...conditionApplyFields("unconscious", null, actor), [`flags.${NS}.${UNDYING_FLAG}`]: { turns } });
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
    content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("skull", "#9b59b6")}Неумирающий — ${esc(actor.name)}</div>
      <div class="roll-threshold">Не умирает сразу: без сознания <b>${turns}</b> Раунд(ов). Вылечите отрицательные Раны до −${UNDYING_RECOVER_AT} и выше — придёт в себя; иначе смерть.</div>
      <button type="button" class="wh-undying-check-btn" data-actor-uuid="${esc(actor.uuid)}" title="Вне боя Раунды не идут: когда срок вышел, решить вручную (МИ или владелец)">Срок вышел: решить</button></div>` }));
}

/** Проверка умирания: конец своего Хода (tick) или кнопка (force — срок считается истёкшим). */
export async function checkUndying(actor, { tick = false, force = false } = {}) {
  const f = actor?.getFlag?.(NS, UNDYING_FLAG);
  if (!f) return null;
  const turnsLeft = force ? 0 : (Number(f.turns) || 0) - (tick ? 1 : 0);
  const verdict = undyingVerdict({ critical: actor.system?.wounds?.critical, turnsLeft });
  if (verdict === "wait") {
    if (tick) await actor.setFlag(NS, UNDYING_FLAG, { turns: turnsLeft });
    return verdict;
  }
  const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
  await actor.update({ [`flags.${NS}.-=${UNDYING_FLAG}`]: null, ...(verdict === "recover" ? conditionRemoveFields("unconscious") : {}) });
  if (verdict === "recover") {
    await card(actor, `Отрицательные Раны −${Number(actor.system?.wounds?.critical) || 0}: умирание прекращается, приходит в себя.`);
  } else {
    const { setDeceased } = await import("../sheets/tabs/body.mjs");
    await setDeceased(actor, true);
    await card(actor, "Срок вышел, Раны не подняты до −7: смерть.");
  }
  return verdict;
}
