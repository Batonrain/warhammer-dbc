// module/combat/signum.mjs
// Сигнум (core стр. 243): кнопка «Подсветить цель» — Атака без броска (попадает
// автоматически), метка signumTarget на носителе до начала его следующего Хода.
// Смысл и чтение метки — rules/signum.mjs.

import { SIGNUM_TARGET_FLAG, signumBonus } from "../rules/signum.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";

/** @returns {Promise<string|undefined>} строка — отказ (кнопка ничего не тратит) */
export async function useSignum(item) {
  const actor = item?.actor;
  if (!actor) return "Сигнум: предмет не у персонажа.";
  const targets = [...(game.user?.targets ?? [])];
  if (targets.length !== 1 || !targets[0]?.actor) return "Сигнум: выберите ровно одну цель (T).";
  const target = targets[0].actor;
  if (target === actor) return "Сигнум: себя подсветить нельзя.";
  const paid = await spendActionPoints(actor, 1, { physical: true, attack: true });
  if (paid === false) return "Сигнум: не хватает действий.";
  const bonus = signumBonus(item);
  await actor.update({ [`flags.${NS}.${SIGNUM_TARGET_FLAG}`]: {
    actorUuid: target.uuid, actorId: target.id, tokenId: targets[0].id ?? "", name: target.name ?? "", bonus
  } });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">🎯 Сигнум — ${esc(actor.name)}</div>
      <div class="roll-threshold">Цель подсвечена: <b>${esc(target.name)}</b> (попадание автоматически). До начала следующего Хода ${esc(actor.name)} союзники с ретинальным дисплеем получают +${bonus} на BS по ней.</div></div>`
  });
}
