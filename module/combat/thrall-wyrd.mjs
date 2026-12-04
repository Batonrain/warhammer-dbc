// module/combat/thrall-wyrd.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тралл-Вирд (Миньон, core-12-m п.8). Книга: «Когда Хозяин Тралл-Вирда
//  находится не дальше W Хозяина ×10 м от него и вызывает Феномен, Прорыв или
//  Отвращение Варпа, он может потратить Реакцию, чтобы ментальной командой
//  убить Тралл-Вирда и центрировать эффект на нём вместо себя».
//
//  Как устроено (тот же приём, что Варп-Замок, combat/warp-lock.mjs):
//   • карточка манифестации с Феноменом/Прорывом получает кнопку, если у
//     псайкера есть живой Тралл-Вирд (Миньон с Чертой Thrall-Wyrd, masterUuid —
//     псайкер, apps/minions.mjs::minionsOf);
//   • клик (владелец псайкера или ГМ): дистанция токенов ≤ W×10 м (W —
//     Характеристика Воли целиком, как пишет книга), Реакция псайкера, Тралл-Вирд
//     констатирован мёртвым; псайкеру эффект больше не грозит — его кнопки на
//     этой карточке не жмут. Куда ляжет площадной эффект вокруг Тралл-Вирда —
//     решает стол (карточка называет его).
//  Раз на карточку (card-once «thrallWyrdUsed»).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { runCardOnce } from "./card-once.mjs";

export const THRALL_WYRD_CARD_FLAG = "thrallWyrdUsed";

const isThrallWyrd = actor => [...(actor?.items ?? [])].some(i => i?.type === "trait" && /Thrall-Wyrd|Тралл-Вирд/i.test(i.name ?? ""));

/** Живые Тралл-Вирды псайкера (Миньоны по masterUuid). */
export function thrallWyrdsOf(psyker, actors = null) {
  if (!psyker?.uuid) return [];
  // Мировые акторы и акторы несвязанных токенов сцен (у них свои флаги смерти).
  // Только итерируемое: заглушки тестов отдают game.actors/scenes простыми объектами (QA 29.11).
  const iter = x => (x && typeof x[Symbol.iterator] === "function") ? [...x] : [];
  // Несвязанные токены — только ТЕКУЩЕЙ сцены: копия на другой сцене — не тот Тралл-Вирд (ревью).
  const list = actors ?? [...iter(globalThis.game?.actors),
    ...iter(globalThis.canvas?.scene?.tokens).filter(t => !t.actorLink && t.actor).map(t => t.actor)];
  return [...list].filter(a => a?.system?.masterUuid === psyker.uuid && isThrallWyrd(a)
    && !a.getFlag?.("warhammer-dbc", "deceased"));
}

/** Радиус: W Хозяина ×10 м. */
export function thrallWyrdRange(psyker) {
  return (Number(psyker?.system?.characteristics?.wp?.total) || 0) * 10;
}

/** Кнопка для карточки с Феноменом/Прорывом ("" — Тралл-Вирда нет). */
export function thrallWyrdButtonHtml(psyker) {
  if (!thrallWyrdsOf(psyker).length) return "";
  return `<div class="roll-threshold wh-owner-only">
    <button type="button" class="wh-thrall-wyrd-btn" data-actor-uuid="${esc(psyker.uuid)}"
      title="Реакция: убить Тралл-Вирда ментальной командой — эффект центрируется на нём (не дальше W×10 м)">
      ${rollIcon("skull", "#9d7cd8")}Тралл-Вирд принимает эффект на себя (Реакция)</button></div>`;
}

/** Клик: проверки, Реакция, смерть Тралл-Вирда, карточка. */
export async function useThrallWyrd(message, psyker) {
  if (!psyker?.isOwner) { ui.notifications?.warn("Приказывает владелец псайкера (или ГМ)."); return false; }
  const range = thrallWyrdRange(psyker);
  const { measureTokens } = await import("./tactical-map.mjs");
  const myTok = psyker.getActiveTokens?.()?.[0];
  const inRange = thrallWyrdsOf(psyker).filter(t => {
    const tt = t.getActiveTokens?.()?.[0];
    if (!myTok) return true;          // у псайкера нет токена — дистанцию решает стол
    if (!tt) return false;            // Тралл-Вирда нет на этой сцене — не рядом
    const m = measureTokens(myTok, tt);
    return !m || m.centerM <= range;
  });
  if (!thrallWyrdsOf(psyker).length) { ui.notifications?.warn("Живого Тралл-Вирда у псайкера нет."); return false; }
  if (!inRange.length) { ui.notifications?.warn(`Тралл-Вирд дальше W×10 = ${range} м.`); return false; }
  const thrall = inRange[0];
  return runCardOnce(message, THRALL_WYRD_CARD_FLAG, async () => {
    const { spendReaction } = await import("./action-economy.mjs");
    if (!await spendReaction(psyker)) { ui.notifications?.warn("Нет Реакции."); return false; }
    const { writeToTarget } = await import("./gm-relay.mjs");
    await writeToTarget(thrall, { kind: "thrallWyrdDeath" }, psyker);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: psyker }),
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("skull", "#9d7cd8")}Тралл-Вирд — ${esc(psyker.name)}</div>
        <div class="roll-threshold">Ментальная команда: <b>${esc(thrall.name)}</b> погибает, Феномен, Прорыв или Отвращение Варпа центрированы на нём. Псайкеру эффект этой карточки не грозит; площадной эффект вокруг Тралл-Вирда — по решению стола.</div></div>` });
    return true;
  }, "С этой карточки Тралл-Вирд уже принял эффект.");
}

/** ГМ/владелец: смерть Тралл-Вирда (сверка — он Миньон инициатора). */
export async function performThrallWyrdDeath(target, initiator) {
  if (!isThrallWyrd(target) || target.system?.masterUuid !== initiator?.uuid) return null;
  const { setDeceased } = await import("../sheets/tabs/body.mjs");
  return setDeceased(target, true);
}
