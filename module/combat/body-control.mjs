// module/combat/body-control.mjs
// ════════════════════════════════════════════════════════════════════════
//  Одержимый: обвязка rules/body-control.mjs.
//   useSwitch — кнопка Таланта Switch / Подменить (запись kind:"script"):
//     раз в Ход, свободное действие, контроль над телом переходит другой душе.
//   chooseSharedDefense / spendSharedDefense — Общая Защита в Уклонении и
//     Парировании (combat/defense.mjs): окно «чем избегать» до броска, трата
//     доп. Реакции второй души — в момент траты обычной Реакции.
// ════════════════════════════════════════════════════════════════════════

import {
  BODY_CONTROL_FLAG, SWITCH_FLAG, SHARED_DEFENSE_FLAG, SOUL_LABEL,
  hasSwitch, hasSharedDefense, bodyController, otherSoul, secondSoulDefence
} from "../rules/body-control.mjs";
import { twinDemonOf } from "../rules/twin-spirit.mjs";
import { isThrottleReady, markThrottleUsed, capabilityUsedPatch } from "../rules/cooldown.mjs";
import {
  isEncounterActive, hasActionEconomy, canSpendReaction, hasReactedToAttack, markReactedToAttack, actionBlockReason, _maybeClearAiming
} from "./action-economy.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
const ICON = "⛧";
const line = html => `<div class="roll-threshold">${html}</div>`;

/** Switch / Подменить: передать тело другой душе (раз в Ход, свободное действие). */
export async function useSwitch(actor) {
  if (!actor) return;
  if (!hasSwitch(actor)) return ui.notifications?.warn("Подменить: нет Таланта Switch.");
  // Без условия «идёт бой»: вне боя отметка и проверка «раз в Ход» сами ничего
  // не делают (rules/cooldown.mjs). В живом бою (QA 11.12) отметка с этим
  // условием не ставилась, и «Подменить» срабатывало сколько угодно раз за Ход.
  if (!isThrottleReady(actor, SWITCH_FLAG, "turn")) {
    return ui.notifications?.warn("Подменить: в этом Ходу контроль уже передавали (раз в Ход).");
  }
  const from = bodyController(actor);
  const to = otherSoul(from);
  // Смена души и метка «раз в Ход» — одним обновлением: отдельная метка после
  // setFlag(bodyControl) в живом бою затиралась (QA 12.12), второй клик проходил.
  await actor.update({
    [to === "demon" ? `flags.${NS}.${BODY_CONTROL_FLAG}` : `flags.${NS}.-=${BODY_CONTROL_FLAG}`]: to === "demon" ? "demon" : null,
    ...capabilityUsedPatch(actor, SWITCH_FLAG, "turn")
  });
  const demon = twinDemonOf(actor);
  const toName = to === "demon" ? (demon?.name ? `демон «${esc(demon.name)}»` : "демон") : "хост";
  await postTestCard(actor, {
    icon: ICON, title: `Подменить — ${esc(actor.name)}`,
    lines: [
      line(`Тело ведёт: <b>${toName}</b> (было: ${SOUL_LABEL[from]}). Свободное действие, раз в Ход.`),
      to === "demon"
        ? line("Демон в теле: S, T и A хоста, свои I, P, W и F; WS и BS — любого из двоих (галочки подмены на вкладке Одержимости).")
        : ""
    ]
  }, { sound: false });
}

/**
 * Окно Общей Защиты до броска Избегания.
 * @returns {Promise<null|false|object>} null — Таланта/Реакции второй души нет или выбрано тело;
 *   false — отмена; объект — профиль второй души (rules/body-control.mjs::secondSoulDefence).
 */
export async function chooseSharedDefense(actor, kind, { attackId = "", against = null } = {}) {
  if (!hasSharedDefense(actor) || !isEncounterActive() || !hasActionEconomy(actor)) return null;
  if (!isThrottleReady(actor, SHARED_DEFENSE_FLAG, "round")) return null;
  if (hasReactedToAttack(actor, attackId)) return null;
  // Тело Оглушено/без сознания или Бежало — Реакций нет ни у одной души (ревью 04.12 п.3): обычный путь откажет сам.
  if (actionBlockReason(actor, { physical: true }) || actor.getFlag?.(NS, "running")) return null;
  const soul = secondSoulDefence(actor, kind, twinDemonOf(actor));
  if (!soul) return null;
  const bodyOk = canSpendReaction(actor, { forDefense: true, attackId, against, ...(kind === "parry" ? { parryAgainst: against } : {}) });
  const word = kind === "dodge" ? "Уклонение" : "Парирование";
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Общая Защита — ${actor.name}` },
    content: `<p>${word}: тратить обычную Реакцию тела или доп. Реакцию второй души (${SOUL_LABEL[soul.soul]}, раз в Раунд)?</p>
      <p>Вторая душа: ${esc(soul.label)} = <b>${soul.total}</b> — без Проявления и Даров.</p>`,
    buttons: [
      ...(bodyOk ? [{ action: "body", label: "Тело — обычная Реакция", default: true }] : []),
      { action: "soul", label: `Вторая душа (${SOUL_LABEL[soul.soul]})`, default: !bodyOk },
      { action: "cancel", label: "Отмена" }
    ],
    rejectClose: false
  }).catch(() => null);
  if (choice === "soul") return soul;
  if (choice === "body") return null;
  return false;
}

/** Потратить доп. Реакцию второй души (раз в Раунд) и закрыть эту атаку для других Реакций. */
export async function spendSharedDefense(actor, attackId = "") {
  await markThrottleUsed(actor, SHARED_DEFENSE_FLAG, "round");
  await markReactedToAttack(actor, attackId);
  await _maybeClearAiming(actor);
  return true;
}
