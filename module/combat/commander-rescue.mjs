// module/combat/commander-rescue.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Командир поднимает подчинённого Запугиванием (core-14 п.9).
//
//  Книга (Навык Intimidate): командир может «вселить в подчинённых больший
//  страх перед командиром, чем перед другими ужасами поля боя, что позволяет
//  им преодолеть Страх или Подавление — для этого командир должен набрать
//  больше Успехов на своём тесте, чем подчинённый набрал Провалов на своём
//  тесте Страха или Подавления».
//
//  Как это устроено:
//   • карточка ПРОВАЛЕННОГО теста Страха или Подавления подчинённого несёт
//     кнопку «🎖 Командир: Intimidate» (только если у бойца есть командир —
//     Командир/Лидер Отряда или командир сброда, command-state.mjs::commandersOf)
//     и флаг commanderRescue { actorUuid, dof, kind, failUndo };
//   • жмёт владелец командира (или ГМ): обычный тест Intimidate командира —
//     Успехи > Провалов карточки → провал преодолён;
//   • снимает последствия хозяин подчинённого или ГМ (по сокету, gm-relay op
//     «commanderRescue»): Страх — тот же откат, что у переброса Демона
//     (fear.mjs::revertFearFailure); Подавление — снять «Подавлен».
//  Попытка одна на карточку (card-once «commanderRescueRolled»).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { intimidateThreshold } from "./intimidate.mjs";
import { commandersOf } from "./command-state.mjs";
import { runCardOnce, cardOnceUsed, markCardOnce } from "./card-once.mjs";
import { FAIL_UNDO_SETTLED_FLAG } from "../rules/fail-undo.mjs";
import { writeToTarget } from "./gm-relay.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
export const COMMANDER_RESCUE_FLAG = "commanderRescue";
export const COMMANDER_RESCUE_ROLLED = "commanderRescueRolled";
export const COMMANDER_RESCUE_DONE = "commanderRescueDone";

/** Хватает ли Успехов командира: строго больше Провалов подчинённого. */
export function commanderRescueWins(successes, dof) {
  return (Number(successes) || 0) > (Number(dof) || 0);
}

/** Флаг карточки провала (null — командира нет, кнопки не будет). */
export function commanderRescueFlag(actor, { dof, kind, failUndo = null }) {
  if (!actor?.uuid || !commandersOf(actor).length) return null;
  return { actorUuid: actor.uuid, dof: Number(dof) || 1, kind, ...(failUndo ? { failUndo } : {}) };
}

/** Секция кнопки для карточки провала ("" — командира нет). */
export function commanderRescueHtml(flag) {
  if (!flag) return "";
  return `<div class="roll-defense-section roll-commander-rescue">
    <div class="roll-defense-title">Командир может поднять бойца (Intimidate: Успехов больше, чем ${flag.dof} Провал.)</div>
    <div class="roll-defense-btns">
      <button type="button" class="wh-commander-rescue-btn" title="Жмёт владелец командира или МИ">🎖 Командир: Intimidate</button>
    </div></div>`;
}

/** Клик по кнопке: тест Intimidate командира; победа — снять последствия провала. */
export async function rollCommanderRescue(message) {
  const ctx = message?.getFlag?.(NS, COMMANDER_RESCUE_FLAG);
  if (!ctx) return false;
  const sub = await fromUuid(ctx.actorUuid).catch(() => null);
  const subActor = sub?.actor ?? sub;
  if (!subActor) { ui.notifications?.warn("⚠️ Боец не найден."); return false; }
  const mine = commandersOf(subActor).filter(c => game.user?.isGM || c.isOwner);
  if (!mine.length) { ui.notifications?.warn("⚠️ Жмёт командир этого бойца (его владелец) или МИ."); return false; }
  const commander = mine[0];
  if (cardOnceUsed(message, FAIL_UNDO_SETTLED_FLAG)) {
    ui.notifications?.warn("Последствия этой карточки уже сняты или переданы переброшенной карточке.");
    return false;
  }
  return runCardOnce(message, COMMANDER_RESCUE_ROLLED, async () => {
    const thr = intimidateThreshold(commander);
    const roll = await new Roll("1d100").evaluate();
    const o = testOutcome(roll.total, thr);
    const successes = o.success ? o.deg : 0;
    const win = commanderRescueWins(successes, ctx.dof);
    let line = `${rollIcon("target", "#c98bff")}${esc(commander.name)}: Intimidate <b>${roll.total}</b> vs ${thr} — `
      + (o.success ? `<span class="roll-success">${successes} Усп.</span>` : `<span class="roll-failure">провал</span>`)
      + ` против ${ctx.dof} Провал. ${esc(subActor.name)}.`;
    if (win) {
      const sent = await writeToTarget(subActor, { kind: "commanderRescue", messageId: message.id }, commander);
      line += sent ? `<br/>↩ <b>${esc(subActor.name)} преодолевает ${ctx.kind === "fear" ? "Страх" : "Подавление"}</b>: страх перед командиром сильнее.`
        : "<br/>Последствия снять некому (нет МИ в игре).";
    } else {
      line += "<br/>Не хватило — провал остаётся.";
    }
    await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor: commander }), rolls: [roll],
      content: `<div class="wh-roll-result"><div class="roll-header">🎖 Командир поднимает бойца</div><div class="roll-threshold">${line}</div></div>` }));
    return true;
  }, "Командир уже пробовал поднять бойца с этой карточки.");
}

/**
 * Можно ли верить флагу карточки (ревью core-14): ChatMessage с любыми флагами
 * может создать любой игрок, а откат ГМ выполняет своими правами. Карточка
 * провала — автора-ГМа или владельца самого бойца (её бросает он).
 */
export function trustedRescueCard(message, target) {
  const author = message?.author ?? null;
  if (!author) return false;
  return !!author.isGM || !!target?.testUserPermission?.(author, "OWNER");
}

/**
 * Снять последствия (хозяин бойца или ГМ; по сокету — ГМ). Сверка на месте:
 * карточка настоящая и про этого бойца, инициатор — его командир, раз на
 * карточку, последствия этой карточки ещё не сняты другим путём (переброс
 * Демона, «Вера в прошлое»).
 */
export async function performCommanderRescue(target, op, initiator) {
  const message = game.messages?.get?.(op.messageId);
  const ctx = message?.getFlag?.(NS, COMMANDER_RESCUE_FLAG);
  if (!ctx || ctx.actorUuid !== target.uuid) return null;
  if (!trustedRescueCard(message, target)) {
    console.warn("Warhammer DBC | commanderRescue: карточка не от МИ и не от владельца бойца — отклонено");
    return null;
  }
  if (!initiator || !commandersOf(target).some(c => c.uuid === initiator.uuid)) return null;
  if (cardOnceUsed(message, COMMANDER_RESCUE_DONE) || cardOnceUsed(message, FAIL_UNDO_SETTLED_FLAG)) return null;
  await markCardOnce(message, COMMANDER_RESCUE_DONE);
  await markCardOnce(message, FAIL_UNDO_SETTLED_FLAG);
  if (ctx.kind === "fear") {
    // Откат Командования (revertMoraleFailure) пишет в документы по uuid из флага
    // и удаляет сообщение — его исполняем только по карточке ГМа. По карточке
    // игрока-владельца — лишь Шок-последствия самого бойца (ревью core-14, 2 круг).
    const { revertFearFailure, revertShock } = await import("./fear.mjs");
    if (message.author?.isGM) return revertFearFailure(target, ctx.failUndo);
    const u = ctx.failUndo ?? {};
    for (const k of ["shock", "infernalWillShock", "hypno"]) await revertShock(target, u[k]);
    return true;
  }
  const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
  // «Залечь» с этой же карточки провала — тоже последствие провала: снимается.
  const wentProneHere = target.getFlag?.(NS, "suppressionProneFrom") === message.id;
  return target.update({ ...conditionRemoveFields("pinned"),
    ...(wentProneHere ? { ...conditionRemoveFields("prone"), [`flags.${NS}.-=suppressionProneFrom`]: null } : {}) });
}
