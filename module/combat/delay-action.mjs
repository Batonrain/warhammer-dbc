// module/combat/delay-action.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Задержка (стр. 12, wdbc-x1nz.2.42): «Полудействие. Персонаж заканчивает
//  свой Ход, но сохраняет одно ОД. До начала своего следующего Хода он может
//  в любой момент потратить его, чтобы совершить любое полудействие или
//  свободное действие. Если он совершал Атаку в свой Ход, действие Задержки
//  не может быть атакой.»
//
//  Банк — не отдельный пул: это буквально system.actionPoints.value, урезанное
//  до 1. canSpendActionPoints/spendActionPoints (action-economy.mjs) уже
//  проверяют это поле БЕЗ учёта «чей сейчас Ход» — любая существующая кнопка
//  (Полудвижение, generic ae-spend-btn и т.п.) уже умеет потратить этот 1 ОД
//  в любой момент, ничего заводить не нужно. Единственное, чего не было —
//  само объявление Задержки (переход «конец Хода + урезка до 1») и запрет
//  тратить этот банк на Атаку, если персонаж уже атаковал в свой Ход
//  (delayNoAttack, гасится тем же тактом, что и остальные turn-scoped флаги —
//  начало следующего своего Хода, ровно книжный срок действия банка).
//
//  Одновременные Действия (стр. 12, wdbc-x1nz.2.43, rules/simultaneous-
//  action.mjs) — когда банк тратится КАК РЕАКЦИЯ на чужое действие (не по
//  собственной инициативе игрока в свободный момент), очерёдность считает
//  тот же примитив, что уже даёт Караул (combat/overwatch.mjs): выше A,
//  тай-брейк Инициатива. Что именно означает победа/проигрыш для конкретной
//  ситуации — по-прежнему решает стол (та же честная граница, что и у
//  Караула: карточка называет победителя, не разыгрывает прерывание за игрока).
// ════════════════════════════════════════════════════════════════════════════

import { hasActionEconomy, isEncounterActive } from "./action-economy.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { attackedThisTurn } from "../rules/turn-flags.mjs";
import { simultaneousActionWinner } from "../rules/simultaneous-action.mjs";

/** Сейчас Ход именно этого актора в трекере боя? */
export function isActorsOwnTurn(actor) {
  const combatant = game.combat?.combatant;
  return !!(combatant?.actor && actor && combatant.actor.uuid === actor.uuid);
}

/**
 * Объявить Задержку. Требует ≥1 ОД (иначе банковать нечего) и активный Encounter
 * (вне боя понятие «Ход» не применимо). Урезает ОД до ровно 1 (книга: «сохраняет
 * ОДНО», не «оставшиеся») и заканчивает Ход актора, если Задержка объявлена в
 * его собственный Ход — combat.nextTurn() зовётся, только если сейчас реально
 * его очередь (вызов с чужого Хода не имеет смысла двигать трекер).
 */
export async function declareDelay(actor) {
  if (!actor) return;
  if (!isEncounterActive() || !hasActionEconomy(actor)) {
    return ui.notifications.warn("⚠️ Задержка имеет смысл только в активном бою.");
  }
  const ap = Number(actor.system.actionPoints?.value) || 0;
  if (ap < 1) return ui.notifications.warn("⚠️ Нет ОД — Задерживать нечего.");
  const noAttack = attackedThisTurn(actor).length > 0;
  await actor.update({
    "system.actionPoints.value": 1,
    "flags.warhammer-dbc.delayNoAttack": noAttack
  });
  await postTestCard(actor, {
    icon: rollIcon("run", "#9fe8b0"), title: `${esc(actor.name)} — Задержка`,
    lines: [`<div class="roll-threshold">Полудействие. Ход закончен, сохранено 1 ОД — можно потратить в любой момент до начала следующего своего Хода на полудействие/свободное действие${
      noAttack ? " (кроме Атаки — уже атаковал в этот Ход)" : ""}.</div>`,
      `<button class="wh-delay-interrupt-btn" type="button" data-actor-uuid="${actor.uuid}">Вмешаться: кто первый?</button>`]
  }, { sound: false });
  if (isActorsOwnTurn(actor) && game.combat) await game.combat.nextTurn();
}

/** Задержанное 1 ОД сейчас нельзя тратить на Атаку — актор уже атаковал в тот Ход, когда объявил Задержку. */
export function delayBlocksAttack(actor) {
  return !!actor?.getFlag?.("warhammer-dbc", "delayNoAttack");
}

/**
 * Кнопка «Вмешаться: кто первый?» на карточке Задержки: сравнивает с тем, чей
 * сейчас Ход. ОД не тратит — его спишет само действие. Срок Задержки — метка
 * delayNoAttack (и false тоже): её снимает начало следующего своего Хода.
 */
export async function resolveDelayInterruptClick(actorUuid) {
  const actor = actorUuid ? await fromUuid(actorUuid).catch(() => null) : null;
  if (!actor) return ui.notifications.warn("Актор уже удалён или не найден.");
  if (!actor.isOwner) return ui.notifications.warn("⚠️ Вмешаться может только владелец персонажа.");
  const acting = game.combat?.combatant?.actor;
  if (!isEncounterActive() || !acting) return ui.notifications.warn("⚠️ Вмешаться можно только в активном бою.");
  if (isActorsOwnTurn(actor)) return ui.notifications.warn("⚠️ Сейчас ваш собственный Ход — вмешиваться не во что.");
  if (actor.getFlag("warhammer-dbc", "delayNoAttack") == null) return ui.notifications.warn("⚠️ Эта Задержка уже закончилась.");
  if ((Number(actor.system.actionPoints?.value) || 0) < 1) return ui.notifications.warn("⚠️ Сохранённое ОД уже потрачено.");
  await postDelaySimultaneousCard(actor, acting);
}

/**
 * Очерёдность, когда Задержанное ОД тратится КАК РЕАКЦИЯ на чужое действие
 * (стр. 12, wdbc-x1nz.2.43) — та же карточка-стиль, что у Караула
 * (combat/overwatch.mjs::offerOverwatchShot), без розыгрыша самого
 * прерывания (решает стол).
 */
export async function postDelaySimultaneousCard(delayingActor, actingActor) {
  // По uuid: у копий одного моба на сцене общий actorId.
  const initiativeOf = actor => [...(game.combat?.combatants ?? [])].find(c => c.actor?.uuid === actor?.uuid)?.initiative ?? 0;
  const winner = simultaneousActionWinner({
    actingCharTotal: Number(actingActor?.system?.characteristics?.ag?.total) || 0,
    reactingCharTotal: Number(delayingActor?.system?.characteristics?.ag?.total) || 0,
    actingInitiative: initiativeOf(actingActor),
    reactingInitiative: initiativeOf(delayingActor)
  });
  await postTestCard(delayingActor, {
    icon: rollIcon("run", "#9fe8b0"), title: `Одновременные Действия — Задержка ${esc(delayingActor.name)}`,
    lines: [`<div class="roll-threshold">Очерёдность (A, тай-брейк Инициатива): первым действует <b>${
      winner === "reacting" ? esc(delayingActor.name) : esc(actingActor?.name ?? "?")
    }</b> — что это значит для конкретной ситуации, решает стол (стр. 12).</div>`]
  }, { sound: false });
}
