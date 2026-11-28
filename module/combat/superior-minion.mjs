// module/combat/superior-minion.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Потеря Превосходящего Миньона (core-12-m п.7, Основная книга, «Миньоны»):
//  «Потеря стоит Хозяину 1d5 Бесчестия». Смерть Миньона констатирована
//  (sheets/tabs/body.mjs::setDeceased) — Хозяину карточка с кнопкой урона в
//  Бесчестие (перманентного — combat/char-damage-button.mjs), нажимает ГМ или
//  владелец Хозяина. Дезертирство система не отслеживает — ту же кнопку ГМ
//  вызывает из этой функции руками (API скриптов не нужен: карточка — из смерти).
// ════════════════════════════════════════════════════════════════════════════

import { MINION_TIERS } from "../constants/minions.mjs";
import { charDamageButtonHtml } from "./char-damage-button.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";

/** Превосходящий ли это Миньон с известным Хозяином. */
export function isSuperiorMinion(actor) {
  const tier = actor?.system?.minionTier;
  return !!(tier && MINION_TIERS[tier]?.unique && actor.system?.masterUuid);
}

/** Карточка Хозяину: «−1d5 Бесчестия» кнопкой. */
export async function offerSuperiorMinionLoss(minion) {
  if (!isSuperiorMinion(minion)) return false;
  const masterUuid = minion.system.masterUuid;
  const master = await fromUuid(masterUuid).catch(() => null);
  const masterActor = master?.actor ?? master;
  if (!masterActor) return false;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: masterActor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("skull", "#c97a7a")}${esc(masterActor.name)} — потерян ${esc(MINION_TIERS[minion.system.minionTier].label)}</div>
      <div class="roll-threshold">${esc(minion.name)} погиб. Книга: потеря стоит Хозяину 1d5 Бесчестия.</div>
      <div class="wh-crit-pills">${charDamageButtonHtml({ formula: "1d5", keys: ["inf"], permanent: true },
        { actorUuid: masterActor.uuid, source: "Потеря Превосходящего Миньона" })}</div>
    </div>`
  });
  return true;
}
