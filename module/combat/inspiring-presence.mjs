// module/combat/inspiring-presence.mjs
//
// Обвязка Черты «Вдохновляющее Присутствие» (Чемпион) над сценой и пулом
// Очков: чистая логика — module/rules/inspiring-presence.mjs.
//
//   inspiringChampionsFor(borrower) — Чемпионы на сцене, чьё Очко может
//     потратить этот персонаж: у Чемпиона Черта, токены — союзники (одна
//     диспозиция), токен бросающего в поле зрения Чемпиона
//     (rules/vision-target.mjs::isTokenInSight — дальность и сектор обзора,
//     без стен: та же приближённая «видимость», что у Иконы Богохульства).
//   spendInspiringInfamy(champion, borrower) — списать Очко Чемпиона: своим
//     клиентом, если он им владеет, иначе через активного ГМа (сокет
//     action:"inspiringPresenceSpend", приёмник — applyInspiringSpendRelay).
//   refundInspiringInfamy(data, {borrower, message}) — вернуть Очко Чемпиону,
//     когда «За Гранью Человека» оставляет первый результат (Sahara 596-r13):
//     своим клиентом или через ГМа (action:"inspiringPresenceRefund",
//     приёмник — applyInspiringRefundRelay; раз на карточку — флаг
//     beyondHumanChampRefund на сообщении).

import { hasRuleFlag } from "../rules/flags.mjs";
import { isTokenInSight } from "../rules/vision-target.mjs";
import { tokenRelationship } from "../regions/auras.mjs";
import { tempInfamyAmount, grantTempInfamy } from "../rules/temp-infamy.mjs";
import { spendFromInfamyPool, actorInfamyPath, actorInfamyValue, changeActorInfamy } from "../apps/infamy-points.mjs";
import { INSPIRING_PRESENCE, canInspire, inspireBlockReason } from "../rules/inspiring-presence.mjs";

const docOf = t => t?.document ?? t;

/** Очки Бесчестия Чемпиона вместе с временным запасом. */
function poolOf(actor) {
  return actorInfamyValue(actor) + tempInfamyAmount(actor);
}

/**
 * @param {Actor} borrower  персонаж, чей тест перебрасывают
 * @returns {{actor:Actor, pool:number, reason:string}[]}
 */
export function inspiringChampionsFor(borrower) {
  if (!borrower) return [];
  const placeables = globalThis.canvas?.tokens?.placeables ?? [];
  const grid = globalThis.canvas?.scene?.grid ?? { size: 100, distance: 1 };
  const own = placeables.filter(t => t.actor?.id === borrower.id).map(docOf);
  if (!own.length) return [];
  const out = [];
  const seen = new Set();
  for (const t of placeables) {
    const champ = t.actor;
    if (!champ || seen.has(champ.id)) continue;
    const doc = docOf(t);
    const sameActor = champ.id === borrower.id;
    if (sameActor || !hasRuleFlag(champ, INSPIRING_PRESENCE)) continue;
    const ok = own.some(o => canInspire({
      sameActor, relation: tokenRelationship(doc.disposition, o.disposition), inSight: isTokenInSight(doc, o, grid)
    }));
    if (!ok) continue;
    seen.add(champ.id);
    const pool = poolOf(champ);
    const canSpend = !!champ.isOwner || !!globalThis.game?.users?.activeGM;
    out.push({ actor: champ, pool, reason: inspireBlockReason({ pool, canSpend }) });
  }
  return out;
}

/**
 * Списать одно Очко Чемпиона.
 * @returns {Promise<{poolValue:number, relayed:boolean}|null>} null — не удалось
 */
export async function spendInspiringInfamy(champion, borrower) {
  if (!champion) return null;
  if (champion.isOwner) {
    const path = actorInfamyPath(champion);
    const spend = await spendFromInfamyPool(champion, 1, path);
    if (!spend) return null;
    await champion.update({ [path]: spend.poolValue });
    return { poolValue: spend.poolValue, relayed: false, tempSpent: spend.tempSpent ?? 0,
      tempSource: spend.tempSource ?? "", tempRestriction: spend.tempRestriction ?? "" };
  }
  if (!globalThis.game?.users?.activeGM) return null;
  // spendId — метка этого списания: ГМ запомнит у Чемпиона, откуда списал
  // (временный запас или постоянный пул), и возврат пойдёт туда же.
  const spendId = globalThis.foundry?.utils?.randomID?.() ?? Math.random().toString(36).slice(2, 18);
  globalThis.game.socket?.emit("system.warhammer-dbc", {
    action: "inspiringPresenceSpend", championUuid: champion.uuid, borrowerUuid: borrower?.uuid ?? "",
    userId: globalThis.game.user?.id, spendId
  });
  return { poolValue: Math.max(0, actorInfamyValue(champion) - 1), relayed: true, spendId };
}

/** Флаг Чемпиона: откуда ГМ списал Очко по сокету — {spendId: {temp, source, restriction}}. */
const RELAY_SPENDS_FLAG = "inspireRelaySpends";
/** Сколько последних списаний помнить: возврат бывает только по свежей карточке. */
const RELAY_SPENDS_KEEP = 8;

/** Запись о списании через ГМа по spendId (null — нет такой). */
export function relayedSpendOf(champion, spendId) {
  if (!spendId) return null;
  return champion?.getFlag?.("warhammer-dbc", RELAY_SPENDS_FLAG)?.[spendId] ?? null;
}

async function rememberRelayedSpend(champion, spendId, spend) {
  if (!spendId || typeof champion?.setFlag !== "function") return;
  const cur = { ...(champion.getFlag?.("warhammer-dbc", RELAY_SPENDS_FLAG) ?? {}) };
  cur[spendId] = { temp: Number(spend?.tempSpent) > 0, source: spend?.tempSource ?? "", restriction: spend?.tempRestriction ?? "" };
  const keys = Object.keys(cur);
  const next = Object.fromEntries(keys.slice(-RELAY_SPENDS_KEEP).map(k => [k, cur[k]]));
  // Перезапись целиком: setFlag объект сливает, лишние старые ключи иначе остались бы.
  if (keys.length > RELAY_SPENDS_KEEP && typeof champion.unsetFlag === "function") await champion.unsetFlag("warhammer-dbc", RELAY_SPENDS_FLAG);
  await champion.setFlag("warhammer-dbc", RELAY_SPENDS_FLAG, next);
}

async function forgetRelayedSpend(champion, spendId) {
  if (!relayedSpendOf(champion, spendId)) return;
  const cur = { ...champion.getFlag("warhammer-dbc", RELAY_SPENDS_FLAG) };
  delete cur[spendId];
  if (typeof champion.unsetFlag === "function") await champion.unsetFlag("warhammer-dbc", RELAY_SPENDS_FLAG);
  if (Object.keys(cur).length) await champion.setFlag("warhammer-dbc", RELAY_SPENDS_FLAG, cur);
}

/**
 * Приёмник сокета у ГМа: списывает Очко, только если у Чемпиона действительно
 * есть Черта и Очко, а просящий владеет тем, чей тест перебрасывается.
 * @param {{championUuid:string, borrowerUuid:string}} data
 * @param {User} requester
 */
export async function applyInspiringSpendRelay(data, requester) {
  const champion = await fromUuid(data?.championUuid).catch(() => null);
  const borrower = await fromUuid(data?.borrowerUuid).catch(() => null);
  const champActor = champion?.actor ?? champion;
  const borrowerActor = borrower?.actor ?? borrower;
  if (!champActor || !borrowerActor) return;
  if (!hasRuleFlag(champActor, INSPIRING_PRESENCE)) {
    return console.warn("Warhammer DBC | inspiringPresenceSpend отклонён: у актора нет Вдохновляющего Присутствия");
  }
  if (requester && !requester.isGM && !borrowerActor.testUserPermission?.(requester, "OWNER")) {
    return console.warn("Warhammer DBC | inspiringPresenceSpend отклонён: просящий не владеет перебрасывающим");
  }
  if (poolOf(champActor) < 1) return;
  const path = actorInfamyPath(champActor);
  const spend = await spendFromInfamyPool(champActor, 1, path);
  if (!spend) return;
  await champActor.update({ [path]: spend.poolValue });
  await rememberRelayedSpend(champActor, data?.spendId, spend);
}

/** Флаг сообщения: Очко Чемпиона по этой карточке уже возвращено. */
export const CHAMP_REFUND_FLAG = "beyondHumanChampRefund";

/**
 * Вернуть Очко Чемпиону туда, откуда оно ушло (временный запас — в запас).
 * Списание через ГМа игрок не видел — тогда откуда списано, знает запись ГМа
 * по championSpendId (relayedSpendOf), а не данные карточки.
 */
async function refundToChampion(champion, data) {
  const relayed = relayedSpendOf(champion, data?.championSpendId);
  const temp = relayed ? relayed.temp : !!data?.championTemp;
  const source = relayed ? relayed.source : data?.championTempSource;
  const restriction = relayed ? relayed.restriction : data?.championTempRestriction;
  if (relayed) await forgetRelayedSpend(champion, data.championSpendId);
  if (temp) {
    await grantTempInfamy(champion, 1, { source: source || "Вдохновляющее Присутствие", restriction: restriction || "" });
    return true;
  }
  return (await changeActorInfamy(champion, 1)).changed;
}

/**
 * Вернуть Очко Чемпиону (За Гранью Человека оставил первый результат).
 * @param {object} data данные beyondHumanRerollData (championUuid…)
 * @param {{borrower:Actor, message:ChatMessage}} ctx
 * @returns {Promise<boolean>} возврат сделан или отправлен ГМу
 */
export async function refundInspiringInfamy(data, { borrower = null, message = null } = {}) {
  const champDoc = data?.championUuid ? await fromUuid(data.championUuid).catch(() => null) : null;
  const champion = champDoc?.actor ?? champDoc;
  if (!champion) return false;
  if (message?.getFlag?.("warhammer-dbc", CHAMP_REFUND_FLAG)) return false;
  if (champion.isOwner) {
    // Флаг — до возврата (ревью 30.11): второй одновременный клик видит его и ничего не возвращает.
    if (message?.isOwner) await message.setFlag("warhammer-dbc", CHAMP_REFUND_FLAG, true);
    return refundToChampion(champion, data);
  }
  if (!globalThis.game?.users?.activeGM || !message?.id) return false;
  globalThis.game.socket?.emit("system.warhammer-dbc", {
    action: "inspiringPresenceRefund", messageId: message.id, championUuid: champion.uuid,
    borrowerUuid: borrower?.uuid ?? "", userId: globalThis.game.user?.id
  });
  return true;
}

/**
 * Приёмник сокета у ГМа: возвращает Очко, только если карточка переброса
 * действительно потратила Очко этого Чемпиона, просящий владеет
 * перебрасывавшим и возврата по этой карточке ещё не было (флаг ставится до
 * возврата — повторный запрос ничего не даст).
 * @param {{messageId:string, championUuid:string}} payload
 * @param {User} requester
 */
const refunding = new Set();

export async function applyInspiringRefundRelay(payload, requester) {
  const message = globalThis.game?.messages?.get?.(payload?.messageId);
  if (!message || message.getFlag?.("warhammer-dbc", CHAMP_REFUND_FLAG) || refunding.has(message.id)) return;
  // Два запроса разом (владелец и совладелец) — второй отбивается до первого await.
  refunding.add(message.id);
  try { await refundRelayed(message, payload, requester); }
  finally { refunding.delete(message.id); }
}

async function refundRelayed(message, payload, requester) {
  const f = message.flags?.["warhammer-dbc"] ?? {};
  const data = f.beyondHumanReroll ?? f.attack?.opts?.beyondHumanReroll ?? null;
  if (!data?.championUuid || data.championUuid !== payload.championUuid) {
    return console.warn("Warhammer DBC | inspiringPresenceRefund отклонён: карточка не тратила Очко этого Чемпиона");
  }
  const borrowerDoc = data.actorUuid ? await fromUuid(data.actorUuid).catch(() => null) : null;
  const borrower = borrowerDoc?.actor ?? borrowerDoc;
  if (requester && !requester.isGM && !borrower?.testUserPermission?.(requester, "OWNER")) {
    return console.warn("Warhammer DBC | inspiringPresenceRefund отклонён: просящий не владеет перебрасывавшим");
  }
  const champDoc = await fromUuid(data.championUuid).catch(() => null);
  const champion = champDoc?.actor ?? champDoc;
  if (!champion) return;
  await message.setFlag("warhammer-dbc", CHAMP_REFUND_FLAG, true);
  await refundToChampion(champion, data);
}
