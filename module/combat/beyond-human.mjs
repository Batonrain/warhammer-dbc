// module/combat/beyond-human.mjs
// ════════════════════════════════════════════════════════════════════════
//  За Гранью Человека, вторая половина (стр. 62) — Foundry-обвязка к
//  module/rules/beyond-human.mjs. [книга] «при перебросе тестов на эту
//  Характеристику может выбрать оставить первый результат, вместо того,
//  чтобы принимать второй (восстанавливая потраченное Очко Бесчестия, если
//  переброс был от его траты)».
//
//  Переброс за Очко в системе — пункт меню Очков на карточке (hooks.mjs::
//  _attachFateContextMenu): он не заменяет карточку, а кладёт рядом новую.
//  Поэтому «оставить первый» — не откат броска, а решение по двум готовым
//  карточкам:
//    • новая карточка получает кнопку «Оставить первый результат»;
//    • нажатие возвращает Очко (если переброс был за своё), гасит новую
//      карточку (кнопки отключены, сверху пометка) и объявляет, что в силе
//      остаётся первая — она никуда не девалась.
//  Это работает и для теста Навыка/Характеристики, и для атаки: у атаки
//  переброс заново бросает всю атаку (место попадания, урон, защита), и
//  гасить приходится именно её карточку.
//
//  Очко Чемпиона, одолженное Вдохновляющим Присутствием (Sahara 596-r13,
//  62-6d8b п.1): «восстанавливая потраченное Очко» — возвращается тому, кто
//  его потратил, то есть Чемпиону: своим клиентом, если он им владеет, иначе
//  активным ГМом по сокету (combat/inspiring-presence.mjs::refundInspiringInfamy).
//  Урон, уже нанесённый по аннулированной карточке атаки, ГМ откатывает
//  кнопкой «Откатить урон (ГМ)» (combat/damage-undo.mjs).
//  [допущение] Дальше первого переброса не идём: «первый» — результат
//  карточки, с которой переброшено.
//  Тесты без листа (Страх, кнопки элитных архетипов — combat/fear.mjs,
//  combat/cult-common.mjs::rollCultTest) кладут Характеристику во флаг
//  testChar (Sahara 62-6d8b п.3) — кнопка есть и у их переброса.
// ════════════════════════════════════════════════════════════════════════

import { canKeepFirstResult, firstResultOutcome, TEST_CHAR_FLAG, rerolledTestChar } from "../rules/beyond-human.mjs";

export { TEST_CHAR_FLAG, rerolledTestChar };
import { changeActorInfamy } from "../apps/infamy-points.mjs";
import { grantTempInfamy, tempInfamyInfo } from "../rules/temp-infamy.mjs";
import { runCardOnce } from "./card-once.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { esc, _degWord } from "../helpers/utils.mjs";
import { cultureKeyOf } from "../rules/legion-culture.mjs";
import { isThrottleReady, markThrottleUsed } from "../rules/cooldown.mjs";

const NS = "warhammer-dbc";

// «Вера и Пламя» (Огненные Ангелы, Культура XIII/fireangels; М3В, Сергей 26.12):
// «один раз за сцену или бой отменить трату Очка Бесчестия и эффект от его траты».
// Та же кнопка, что у За Гранью Человека, на переброс за своё Очко; лимит сцены —
// свой ключ, не общий с перебросами Культур (rules/legion-culture-reroll.mjs).
export const FAITH_FLAME_USAGE = "faithAndFlame";
export function faithFlameReady(actor) {
  return cultureKeyOf(actor) === "XIII/fireangels" && isThrottleReady(actor, FAITH_FLAME_USAGE, "scene");
}

/** Ключ флага сообщения с данными о переброске. */
export const BEYOND_HUMAN_FLAG = "beyondHumanReroll";

/**
 * Данные о переброске для флагов новой карточки. null — оставить первый
 * результат нельзя (нет Таланта на эту Характеристику), кнопки не будет.
 * @param {Actor} actor бросающий
 * @param {object} p
 * @param {string} p.charKey Характеристика теста
 * @param {number} p.firstRv первый результат d100
 * @param {?number} p.threshold Порог первого результата (null — не известен)
 * @param {?object} p.spend итог spendFromInfamyPool своего Очка; null — Очко чужое
 * @param {?Actor} p.champion Чемпион, чьё Очко потрачено (Вдохновляющее Присутствие)
 * @param {?object} p.championSpend итог spendInspiringInfamy (временный запас Чемпиона)
 */
export function beyondHumanRerollData(actor, { charKey, firstRv, threshold = null, spend = null, champion = null, championSpend = null } = {}) {
  if (!actor) return null;
  const faith = !canKeepFirstResult(actor, charKey) && !!spend && faithFlameReady(actor);
  if (!faith && !canKeepFirstResult(actor, charKey)) return null;
  return {
    actorUuid: actor.uuid, charKey, ...(faith ? { faith: true } : {}),
    firstRv: Number(firstRv), threshold: threshold == null ? null : Number(threshold),
    own: !!spend,
    temp: Number(spend?.tempSpent) > 0,
    tempSource: spend?.tempSource ?? "", tempRestriction: spend?.tempRestriction ?? "",
    ...(champion?.uuid ? { championUuid: champion.uuid, championName: champion.name ?? "",
      championTemp: Number(championSpend?.tempSpent) > 0,
      ...(championSpend?.spendId ? { championSpendId: championSpend.spendId } : {}),
      championTempSource: championSpend?.tempSource ?? "", championTempRestriction: championSpend?.tempRestriction ?? "" } : {})
  };
}

/** Данные о переброске с сообщения (тест — в самом флаге, атака — в опциях). */
export function beyondHumanDataOf(message) {
  const f = message?.flags?.[NS] ?? {};
  return f[BEYOND_HUMAN_FLAG] ?? f.attack?.opts?.[BEYOND_HUMAN_FLAG] ?? null;
}

/** Блок с кнопкой для отрисованной карточки; пустая строка — кнопки нет. */
export function keepFirstButtonHtml(data, { used = false } = {}) {
  if (!data?.actorUuid) return "";
  const hint = data.own
    ? "Первый результат остаётся в силе, эта карточка аннулируется, потраченное Очко возвращается."
    : data.championUuid
      ? `Первый результат остаётся в силе, эта карточка аннулируется, Очко возвращается Чемпиону${data.championName ? ` (${data.championName})` : ""}.`
      : "Первый результат остаётся в силе, эта карточка аннулируется.";
  if (data.faith) return `<div class="roll-threshold"><button type="button" class="wh-beyond-human-keep-btn"
      ${used ? "disabled" : ""} title="Отменить трату Очка: оно вернётся, в силе останется первый бросок (${data.firstRv})"
      >🔥 Вера и Пламя: отменить трату</button><div class="dim">Раз за сцену или бой. Очко вернётся, останется первый бросок.</div></div>`;
  return `<div class="roll-threshold"><button type="button" class="wh-beyond-human-keep-btn"
      ${used ? "disabled" : ""} title="${esc(hint)}"
      >↩ За Гранью Человека: оставить первый результат (${data.firstRv})</button></div>`;
}

/** Возврат Очка туда, откуда оно было списано. «champion» — Очко вернулось Чемпиону. */
async function refundPoint(actor, data, message) {
  if (!data.own) {
    if (!data.championUuid) return false;
    const { refundInspiringInfamy } = await import("./inspiring-presence.mjs");
    return (await refundInspiringInfamy(data, { borrower: actor, message })) ? "champion" : false;
  }
  if (data.temp) {
    const info = tempInfamyInfo(actor);
    await grantTempInfamy(actor, 1, {
      source: data.tempSource || info?.source || "За Гранью Человека",
      restriction: data.tempRestriction || info?.restriction || ""
    });
    return true;
  }
  await changeActorInfamy(actor, 1, { refund: true });
  return true;
}

/** Содержимое аннулированной карточки: пометка сверху, кнопки отключены. */
export function voidedContent(content, source = "За Гранью Человека") {
  const banner = `<div class="roll-crit roll-crit-failure">↩ Аннулировано: оставлен первый результат (${source})</div>`;
  return banner + String(content ?? "").replace(/<button\b/g, "<button disabled");
}

/**
 * Обработчик кнопки. true — первый результат оставлен.
 * @param {ChatMessage} message карточка переброса (вторая)
 */
export async function keepFirstResult(message) {
  const data = beyondHumanDataOf(message);
  const actor = data?.actorUuid ? await fromUuid(data.actorUuid).catch(() => null) : null;
  if (!data || !actor) { ui.notifications?.warn("Персонаж не найден."); return false; }
  if (!actor.isOwner) { ui.notifications?.warn("Оставить первый результат может только владелец персонажа."); return false; }
  if (data.faith && !faithFlameReady(actor)) {
    ui.notifications?.warn(`${actor.name}: «Вера и Пламя» в этой сцене уже использована.`);
    return false;
  }
  if (!data.faith && !canKeepFirstResult(actor, data.charKey)) {
    ui.notifications?.warn(`${actor.name}: нет Таланта «За Гранью Человека» на эту Характеристику.`);
    return false;
  }
  const source = data.faith ? "Вера и Пламя" : "За Гранью Человека";
  // Литерал ключа — белый список сокета (CARD_ONCE_FLAGS, combat/card-once.mjs).
  return runCardOnce(message, "beyondHumanKept", async () => {
    if (data.faith) await markThrottleUsed(actor, FAITH_FLAME_USAGE, "scene");
    const refunded = await refundPoint(actor, data, message);
    try { await message.update({ content: voidedContent(message.content, source) }); }
    catch (e) { console.warn("Warhammer DBC | За Гранью Человека: не удалось погасить карточку переброса:", e); }

    const first = firstResultOutcome({ rv: data.firstRv, threshold: data.threshold });
    const abbr = CHARACTERISTICS[data.charKey]?.abbr ?? data.charKey;
    const outcome = first.success == null
      ? `<span class="roll-success">В силе первый результат: ${data.firstRv}</span>`
      : first.success
        ? `<span class="roll-success">В силе первый результат: Успех — ${first.deg} ${_degWord(first.deg)}</span>`
        : `<span class="roll-failure">В силе первый результат: Провал — ${first.deg} ${_degWord(first.deg)}</span>`;
    await postTestCard(actor, {
      icon: rollIcon("spark", "#4dffa6"),
      title: data.faith ? `🔥 Вера и Пламя — ${esc(actor.name)}` : `За Гранью Человека (${esc(abbr)}) — ${esc(actor.name)}`,
      lines: [
        rollStatLine({ label: "Первый бросок", rv: data.firstRv, threshold: data.threshold }),
        `<div class="roll-threshold">Переброс аннулирован.${refunded === "champion"
          ? ` Очко возвращено Чемпиону${data.championName ? ` — ${esc(data.championName)}` : ""}.`
          : refunded ? " Потраченное Очко возвращено." : ""}</div>`
      ],
      outcome
    }, { sound: false, speaker: message.speaker });
    // Урон по аннулированной карточке атаки уже нанесли — ГМу карточка
    // «Откатить урон (ГМ)» (combat/damage-undo.mjs, Sahara 596-r13).
    if (message.flags?.[NS]?.attack) {
      try { const { postDamageUndoOffer } = await import("./damage-undo.mjs"); await postDamageUndoOffer(message); }
      catch (e) { console.warn("Warhammer DBC | За Гранью Человека: карточка отката урона не создана:", e); }
    }
    return true;
  }, "Здесь первый результат уже оставлен.");
}
