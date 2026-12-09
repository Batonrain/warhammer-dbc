// module/apps/item-activation.mjs
// ════════════════════════════════════════════════════════════════════════
//  Активация «до конца боя или сцены» — Foundry-сторона
//  rules/item-activation.mjs (там — смысл флага и где он читается).
//
//    activateItemUntil(item, { label, text })  — включить; зовётся из кода
//      записи kind:"script" с ценой. Уже включено — вернёт строку отказа:
//      runMechScriptEntry тогда цену не списывает.
//    deactivateItem(item)                       — выключить (кнопкой или
//      концом боя/сцены).
//    clearActivationsOnCombatEnd(combat)        — deleteCombat (hooks.mjs).
//    clearActivationsOnSceneEnd()               — «🎬 Новая сцена»/«⏻ Сессия»
//      (apps/game-session.mjs); срочные (seconds) не трогает.
//    clearExpiredActivations(worldTime)         — updateWorldTime (hooks.mjs):
//      снять срочные активации, чей срок вышел; с продлением (renew) — вместо
//      снятия карточка «Вернуться / Потратить …» (Боевая форма Вампира, #595).
//    resolveActivationRenew(item, choice)       — кнопка этой карточки.
// ════════════════════════════════════════════════════════════════════════

import { ACTIVATED_FLAG, activationState, activationData, endsWithCombat, endsWithScene, activationExpired,
         activationExpiryAction, endsAtTurnStart } from "../rules/item-activation.mjs";
import { combatOfActor } from "../combat/actor-combat.mjs";
import { worldAndTokenActors } from "../migrations/unlinked-tokens.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";

async function postCard(actor, title, text) {
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${esc(title)}</div>
      ${text ? `<div class="roll-threshold">${esc(text)}</div>` : ""}
    </div>`
  }, game.settings.get("core", "rollMode")));
}

/**
 * Включить предмет до конца боя или сцены.
 * @returns {Promise<string|undefined>} строка — отказ (цена не списывается)
 */
export async function activateItemUntil(item, { label = "", text = "", sceneOnly = false, seconds = 0, renew = null, untilTurn = false } = {}) {
  const actor = item?.actor ?? item?.parent ?? null;
  const name = label || item?.name || "Способность";
  if (!actor) return ui.notifications?.warn(`«${name}»: нет персонажа-владельца.`) || "нет владельца";
  if (activationState(item)) {
    return ui.notifications?.warn(`«${name}» уже действует.`) || "уже включено";
  }
  // seconds — срок по «Летоисчислению» (Боевая форма Вампира: Cor.b×10 минут):
  // ни конец боя, ни «Новая сцена» такую активацию не снимают, только срок.
  const dur = Math.max(0, Math.round(Number(seconds) || 0));
  const now = Number(game.time?.worldTime) || 0;
  // sceneOnly — «до конца сцены» (Атраментар): конец боя активацию не снимает.
  const combat = sceneOnly || dur ? null : combatOfActor(actor);
  await item.setFlag(NS, ACTIVATED_FLAG, activationData({
    combatId: combat?.started ? combat.id : "", at: now, until: dur ? now + dur : 0,
    renew: renew ? { ...renew, seconds: dur } : null, untilTurn
  }));
  const term = untilTurn ? `Действует до начала следующего Хода${combat?.started ? "" : " (вне боя — до конца сцены)"}.` : dur
    ? `Действует ${Math.round(dur / 60)} мин. игрового времени (снимется само, когда «Летоисчисление» дойдёт до срока) или до возврата кнопкой.`
    : `Действует до конца ${combat?.started ? "боя или сцены" : "сцены"}.`;
  await postCard(actor, `${name} — ${actor.name}`, `${text ? `${text} ` : ""}${term}`);
  return undefined;
}

/** Выключить предмет (конец боя/сцены или вручную). */
export async function deactivateItem(item, { silent = false } = {}) {
  if (!activationState(item)) return false;
  await item.unsetFlag(NS, ACTIVATED_FLAG);
  // Фетиш (combat/fetish.mjs): эффект активации — ActiveEffect на предмете, снимается вместе с ней.
  if (item.flags?.[NS]?.fetish) {
    const { clearFetishEffects } = await import("../combat/fetish.mjs");
    await clearFetishEffects(item);
  }
  const actor = item.actor ?? item.parent;
  // Грозная Форма Ревенанта: воплощённый Дух (10 Аблативных Ран) уходит вместе с ней.
  if (actor?.flags?.[NS]?.dreadFormAblative) await (await import("../combat/revenant-pact.mjs")).endDreadForm(actor);
  if (!silent && actor) await postCard(actor, `${item.name} — ${actor.name}`, "Действие закончилось.");
  return true;
}

/** Предметы актора с включённой активацией. */
const activatedItems = actor => [...(actor?.items ?? [])].filter(i => activationState(i));

/** Конец боя: выключить всё, что включили В ЭТОМ бою. */
export async function clearActivationsOnCombatEnd(combat) {
  if (!combat) return;
  const actors = new Set();
  for (const c of combat.combatants ?? []) if (c?.actor) actors.add(c.actor);
  for (const actor of actors) {
    for (const item of activatedItems(actor)) {
      if (endsWithCombat(activationState(item), combat.id)) await deactivateItem(item, { silent: true });
    }
  }
}

/** Начало Хода: выключить у ходящего то, что включено «до начала следующего Хода». */
export async function clearActivationsOnTurnStart(combat) {
  const actor = combat?.combatant?.actor;
  for (const item of activatedItems(actor)) {
    if (endsAtTurnStart(activationState(item), combat.id)) await deactivateItem(item);
  }
}

/** Конец сцены: выключить всё, кроме срочного (его снимает срок). */
export async function clearActivationsOnSceneEnd() {
  for (const actor of worldAndTokenActors()) {
    for (const item of activatedItems(actor)) {
      if (endsWithScene(activationState(item))) await deactivateItem(item, { silent: true });
    }
  }
}

/**
 * Ход «Летоисчисления» (updateWorldTime, hooks.mjs): снять срочные активации,
 * чей срок вышел. Карточка «Действие закончилось» — от deactivateItem.
 */
// Предметы, чей срок обрабатывается прямо сейчас (Sahara 13-5): проверка и
// отметка стоят до первого await — параллельный обход (второй сдвиг времени
// раньше, чем первый дописал флаг pending) предмет пропускает, вторая
// карточка «Срок вышел» не появляется. Основная защита — очередь обработчика
// updateWorldTime (helpers/serial-queue.mjs); это — страховка для любого
// другого вызова.
const expiring = new Set();

export async function clearExpiredActivations(worldTime) {
  for (const actor of worldAndTokenActors()) {
    for (const item of activatedItems(actor)) {
      const state = activationState(item);
      if (!activationExpired(state, worldTime)) continue;
      const what = activationExpiryAction(state);
      if (what === "wait") continue;
      const key = item.uuid ?? `${actor.uuid}.${item.id}`;
      if (expiring.has(key)) continue;
      expiring.add(key);
      try {
        if (what === "deactivate") await deactivateItem(item);
        else if (what === "offer") await offerActivationRenew(item, state);
      } finally { expiring.delete(key); }
    }
  }
}

/** Карточка выбора по сроку: «Вернуться» или «Потратить <цена>» (форма держится до выбора). */
async function offerActivationRenew(item, state) {
  const actor = item.actor ?? item.parent;
  await item.setFlag(NS, ACTIVATED_FLAG, { ...state, pending: true });
  if (!actor) return;
  const price = state.renew.label || `${state.renew.amount}`;
  const uuid = esc(item.uuid ?? "");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${esc(item.name)} — ${esc(actor.name)}</div>
      <div class="roll-threshold">Срок вышел: нужно вернуться в обычную форму или потратить ещё ${esc(price)}. Пока выбора нет, форма держится.</div>
      <div class="wh-crit-pills">
        <button type="button" class="wh-activation-renew-btn" data-item-uuid="${uuid}" data-choice="back">↩ Вернуться</button>
        <button type="button" class="wh-activation-renew-btn" data-item-uuid="${uuid}" data-choice="renew">Потратить ${esc(price)}</button>
      </div>
    </div>`
  }, game.settings.get("core", "rollMode")));
}

/**
 * Кнопка карточки продления. "back" — снять активацию; "renew" — списать цену
 * и начать новый срок той же длины от текущего времени. Не хватило — форма
 * остаётся, выбор ждёт (можно нажать «Вернуться»).
 */
export async function resolveActivationRenew(item, choice) {
  const state = activationState(item);
  if (!state?.pending || !state.renew) {
    return ui.notifications?.warn(`«${item?.name ?? ""}»: выбор уже сделан.`);
  }
  if (choice === "back") return deactivateItem(item);
  if (choice !== "renew") return;
  const actor = item.actor ?? item.parent;
  const { spendCapabilityCost } = await import("../combat/capability-cost.mjs");
  if (!await spendCapabilityCost(actor, { pool: state.renew.pool, amount: state.renew.amount }, "Боевая форма — продление")) return;
  const now = Number(game.time?.worldTime) || 0;
  const seconds = Number(state.renew.seconds) || Math.max(0, Number(state.until) - Number(state.at));
  // pending: false явно — setFlag в Foundry сливает объект, пропуск ключа его не снимет.
  await item.setFlag(NS, ACTIVATED_FLAG, { ...state, pending: false, at: now, until: now + seconds });
  if (actor) await postCard(actor, `${item.name} — ${actor.name}`, `Форма продлена ещё на ${Math.round(seconds / 60)} мин. игрового времени.`);
}
