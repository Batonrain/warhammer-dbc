// module/combat/chaos-throne.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Трон Хаоса (core стр. 260) — обвязка Foundry. Правила и допущения —
//  rules/chaos-throne.mjs.
//
//  • Кнопка «чемпион у трона» (предмет): Inf 60+ и непустой щит — тумблер
//    «Включена»; пока включён — живая выдача Daemonic (2), From Beyond,
//    Stuff of Nightmares (Конструктор, apps/mechanics.mjs::syncLiveGrants).
//  • Непоглощённый урон без Sanctified — на щит (combat/damage.mjs →
//    chaosThroneAbsorb): чемпион Ран не теряет; щит до 0 — трон выключается.
//  • Кнопка «доп. Ход» (раз в Раунд, в бою, не в свой Ход): ОД восполняются.
//  • Кнопка «душа умерла рядом»: щит +W.b выбранного (T) мертвеца в Cor.b м
//    от чемпиона [допущение: трон — у чемпиона, раз эффекты действуют лишь рядом].
//  • Кнопка в карточке Феномена/Прорыва: игнорировать эффект на себе за 10 Ран щита.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../rules/cooldown.mjs";
import {
  activeThrone, throneRefusal, throneAbsorb, throneFeed, throneFeedRadius, throneShieldNow, throneShieldMax,
  CHAOS_THRONE_SHIELD_FLAG, CHAOS_THRONE_IGNORE_COST, CHAOS_THRONE_TURN_FLAG
} from "../rules/chaos-throne.mjs";

const NS = "warhammer-dbc";
const card = async (actor, title, lines) => {
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(actor, { icon: "🪑 ", title: `${title} — ${esc(actor.name)}`,
    lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { sound: false });
};

/** Конвейер урона: непоглощённый урон без Sanctified уходит на щит трона. */
export async function chaosThroneAbsorb(actor, net) {
  const throne = activeThrone(actor, isItemActive);
  if (!throne || !(net > 0)) return { net, note: "" };
  const r = throneAbsorb(throneShieldNow(throne), net);
  await throne.update({ [`flags.${NS}.${CHAOS_THRONE_SHIELD_FLAG}`]: r.shieldAfter, ...(r.depleted ? { "system.active": false } : {}) });
  const note = `Трон Хаоса: ${net} непоглощённого урона ушло на щит трона (${r.shieldAfter + r.absorbed} → ${r.shieldAfter})`
    + (r.lost ? `, лишние ${r.lost} потеряны` : "")
    + (r.depleted ? "; щит пуст — эффекты трона отключены." : ".");
  return { net: r.net, note };
}

/** Кнопка: чемпион у трона / ушёл. */
export async function toggleChaosThrone(item) {
  const actor = item?.actor;
  if (!actor) return "Трон Хаоса должен быть связан с чемпионом (на его листе).";
  const on = !item.system?.active;
  if (on) {
    const why = throneRefusal(actor, item);
    if (why) return why;
  }
  await item.update({ "system.active": on });
  ui.notifications?.info(`Трон Хаоса: ${on ? `${actor.name} у трона — Daemonic (2), From Beyond, Stuff of Nightmares; щит ${throneShieldNow(item)}/${throneShieldMax(item)}` : `${actor.name} покинул трон — эффекты сняты`}.`);
  return null;
}

/** Кнопка: полноценный дополнительный Ход (раз в Раунд, после Хода врага). */
export async function chaosThroneExtraTurn(item) {
  const actor = item?.actor;
  const { isEncounterActive, isOwnTurn, effectiveActionPointsMax } = await import("./action-economy.mjs");
  if (!actor || activeThrone(actor, isItemActive) !== item) return "Трон Хаоса не действует (чемпион не у трона или щит пуст).";
  if (!isEncounterActive()) return "Дополнительный Ход Трона — только в бою.";
  if (isOwnTurn(actor)) return "Дополнительный Ход Трона — после завершения Хода враждебного персонажа, не в свой Ход.";
  if (!isCapabilityAvailable(actor, CHAOS_THRONE_TURN_FLAG, "round")) return "Дополнительный Ход Трона уже был в этом Раунде.";
  await actor.update({ "system.actionPoints.value": effectiveActionPointsMax(actor) });
  await markCapabilityUsed(actor, CHAOS_THRONE_TURN_FLAG, "round");
  await card(actor, "Трон Хаоса", [`${esc(actor.name)} проводит полноценный дополнительный Ход (ОД восполнены; раз в Раунд).`]);
  return null;
}

/** Кнопка: разумный с душой умер в Cor.b м — щит +W.b (цель — выбранный T токен мертвеца). */
export async function feedChaosThrone(item) {
  const actor = item?.actor;
  if (!actor) return "Трон не связан с чемпионом.";
  const target = [...(game.user?.targets ?? [])][0];
  const dead = target?.actor;
  if (!dead) return "Выберите (T) токен умершего.";
  const mine = actor.getActiveTokens?.(false, true)?.[0];
  const radius = throneFeedRadius(actor);
  if (mine && canvas?.scene) {
    const d = tokenDocDistance(mine, target.document ?? target, canvas.scene.grid);
    if (d > radius) return `${dead.name} умер дальше Cor.b (${radius} м) — трон его душу не берёт.`;
  }
  const wb = Number(dead.system?.characteristics?.wp?.bonus) || 0;
  const before = throneShieldNow(item);
  const after = throneFeed(item, wb);
  await item.setFlag(NS, CHAOS_THRONE_SHIELD_FLAG, after);
  await card(actor, "Трон Хаоса", [`Душа ${esc(dead.name)} напитала трон: щит +${wb} (W.b) — ${before} → ${after}/${throneShieldMax(item)}. Жив ли и разумен ли умерший с душой — решает стол.`]);
  return null;
}

/** Кнопка в карточке Феномена/Прорыва (пусто — трона нет или щит меньше 10). */
export function throneIgnoreButtonHtml(actor) {
  const throne = activeThrone(actor, isItemActive);
  if (!throne || throneShieldNow(throne) < CHAOS_THRONE_IGNORE_COST) return "";
  return `<div class="roll-threshold wh-owner-only">
    <button type="button" class="wh-throne-ignore-btn" data-actor-uuid="${esc(actor.uuid)}"
      title="Трон Хаоса: проигнорировать любой эффект Феномена, Прорыва или Отвращения Варпа на себе за ${CHAOS_THRONE_IGNORE_COST} Ран щита (сейчас ${throneShieldNow(throne)})">
      🪑 Трон Хаоса: игнорировать эффект на себе (−${CHAOS_THRONE_IGNORE_COST} Ран щита)
    </button></div>`;
}

/** Клик кнопки игнорирования (hooks.mjs). */
export async function handleThroneIgnoreClick(message, btn) {
  const doc = await fromUuid(btn.dataset.actorUuid || "").catch(() => null);
  const actor = doc?.actor ?? doc;
  if (!actor?.isOwner) { ui.notifications?.warn("Щит трона тратит владелец чемпиона (или ГМ)."); return false; }
  const throne = activeThrone(actor, isItemActive);
  const shield = throne ? throneShieldNow(throne) : 0;
  if (!throne || shield < CHAOS_THRONE_IGNORE_COST) { ui.notifications?.warn("Трон Хаоса не действует или в щите меньше 10 Ран."); return false; }
  const { runCardOnce } = await import("./card-once.mjs");
  return runCardOnce(message, "throneIgnoreUsed", async () => {
    const after = shield - CHAOS_THRONE_IGNORE_COST;
    await throne.update({ [`flags.${NS}.${CHAOS_THRONE_SHIELD_FLAG}`]: after, ...(after <= 0 ? { "system.active": false } : {}) });
    await card(actor, "Трон Хаоса", [`Эффект Феномена/Прорыва/Отвращения на ${esc(actor.name)} проигнорирован: щит ${shield} → ${after}${after <= 0 ? " — пуст, эффекты трона отключены" : ""}.`]);
    return true;
  }, "С этой карточки трон уже защитил.");
}
