// module/apps/blood-shield.mjs
//
// UI/действие Таланта «Blood Shield / Кровавый Щит» (wdbc-173l) — см.
// module/rules/blood-shield.mjs про арифметику и почему тест сохранения на
// конец Хода не смоделирован. Кнопка на листе Таланта: ищет у актора
// снаряжённое демон-оружие с порабощённым демоном (subdued) и грантует
// W.b демона аблативных Ран (потолок W.b×2) — момент «убил рукопашной этим
// оружием» GM/игрок подтверждает нажатием, автодетекта убийства нет.

import { isBloodShieldItem, isSubduedDaemonWeapon, bloodShieldGrant, bloodShieldLoseAll,
         BLOOD_SHIELD_FLAG, bloodShieldShrinkToFit } from "../rules/blood-shield.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

export { isBloodShieldItem };

const FLAG = "warhammer-dbc";

/** Снаряжённое демон-оружие с порабощённым демоном, если есть. */
function equippedSubduedDaemonWeapon(actor) {
  return actor?.items?.find(i => i.type === "weapon" && i.system?.equipped && isSubduedDaemonWeapon(i)) || null;
}

/**
 * Ресинк ПОСЛЕ того, как общий ablative пул уменьшился по другой причине
 * (поглощение урона) — вызывать из хука updateActor.
 */
export async function reconcileBloodShieldToFit(actor) {
  const prev = Number(actor.getFlag(FLAG, BLOOD_SHIELD_FLAG)) || 0;
  if (prev <= 0) return;
  const result = bloodShieldShrinkToFit(actor.system, prev);
  if (!result) return;
  await actor.update({
    "system.wounds.ablativeMax": result.ablativeMax,
    [`flags.${FLAG}.${BLOOD_SHIELD_FLAG}`]: result.contribution
  });
}

/** Метка «насытился в этот Ход» и счёт Ходов подряд без убийств (core-13 п.5). */
export const BLOOD_SHIELD_FED_FLAG = "bloodShieldFedTurn";
export const BLOOD_SHIELD_STREAK_FLAG = "bloodShieldStreak";

// Метка Хода — бой, Раунд и чей Ход (combatantId, а не номер: порядок
// Инициативы может смениться). Кнопка жмётся В Ход — метка текущего Хода;
// конец Хода приходит, когда бой УЖЕ перешёл к следующему, — поэтому там
// сверяемся с combat.previous (ядро Foundry: состояние до перехода).
const turnMark = (combat) => combat ? { combatId: combat.id, round: Number(combat.round) || 0,
  combatantId: combat.combatant?.id ?? combat.current?.combatantId ?? null } : null;
const endedTurnMark = (combat) => {
  const p = combat?.previous;
  if (!p || p.round == null) return turnMark(combat);
  return { combatId: combat.id, round: Number(p.round) || 0, combatantId: p.combatantId ?? null };
};
const sameTurn = (a, b) => !!a && !!b && a.combatId === b.combatId && a.round === b.round
  && (a.combatantId ?? null) === (b.combatantId ?? null);

/**
 * Конец Хода Кузнеца Крови (core-13 п.5, книга): «В Ход когда он никого не
 * убил, в конце Хода Кузнец Крови должен пройти тест на W+0, или потерять все
 * эти аблативные Раны. За каждый последующий Ход без убийств этот тест
 * получает −10». Убийство подтверждает кнопка «Насытился» — она же ставит
 * метку Хода и сбрасывает счёт. Успех — счёт +1, провал — щит развеян.
 */
export async function bloodShieldTurnEnd(actor, combat = globalThis.game?.combat) {
  const contribution = Number(actor?.getFlag?.(FLAG, BLOOD_SHIELD_FLAG)) || 0;
  if (!actor || contribution <= 0 || !combat) return null;
  const item = actor.items?.find?.(isBloodShieldItem);
  if (!item || item.flags?.[FLAG]?.archetypeSuppressed) return null;
  if (sameTurn(actor.getFlag(FLAG, BLOOD_SHIELD_FED_FLAG), endedTurnMark(combat))) return null;
  const streak = Math.max(0, Number(actor.getFlag(FLAG, BLOOD_SHIELD_STREAK_FLAG)) || 0);
  const mod = -10 * streak;
  const wp = Number(actor.system?.characteristics?.wp?.total) || 0;
  const roll = await new Roll("1d100").evaluate();
  const success = testOutcome(roll.total, wp + mod).success;
  if (success) await actor.setFlag(FLAG, BLOOD_SHIELD_STREAK_FLAG, streak + 1);
  await postTestCard(actor, {
    icon: rollIcon("blood", "#8b1a1a"),
    title: "Blood Shield — Ход без убийства",
    lines: [`<div class="roll-threshold">Тест W${mod ? mod : "+0"} (<b>${wp + mod}</b>): <b>${roll.total}</b> — ${success
      ? `<span class="roll-success">щит держится</span> (следующий Ход без убийства — W${mod - 10})`
      : `<span class="roll-failure">щит развеян</span>`}</div>`]
  }, { rolls: [roll] });
  if (!success) {
    await useBloodShieldLose(actor, item);
    await actor.setFlag(FLAG, BLOOD_SHIELD_STREAK_FLAG, 0);
  }
  return success;
}

/** Нажатие кнопки «Насытился убийством». */
export async function useBloodShieldKill(actor, item) {
  if (!isBloodShieldItem(item) || !actor) return;
  // Соглашение Доблести нарушено — Таланты Архетипа погашены (rules/archetype-suppression.mjs).
  if (item.flags?.[FLAG]?.archetypeSuppressed) {
    ui.notifications?.warn("Кровавый Щит погашен: Соглашение Доблести нарушено.");
    return;
  }
  const weapon = equippedSubduedDaemonWeapon(actor);
  if (!weapon) {
    ui.notifications?.warn("Нет снаряжённого демон-оружия с порабощённым демоном.");
    return;
  }
  const demonWb = Number(weapon.system?.daemonWeapon?.demonWb) || 0;
  const prevContribution = Number(actor.getFlag(FLAG, BLOOD_SHIELD_FLAG)) || 0;
  const result = bloodShieldGrant(actor.system, prevContribution, demonWb);
  if (!result) {
    // Щит уже на потолке — убийство всё равно «кормит» этот Ход: теста W в
    // конце Хода нет, счёт Ходов без убийств сброшен (книга не делает
    // исключения для полного щита).
    if (demonWb > 0) await actor.update({
      [`flags.${FLAG}.${BLOOD_SHIELD_FED_FLAG}`]: turnMark(globalThis.game?.combat),
      [`flags.${FLAG}.${BLOOD_SHIELD_STREAK_FLAG}`]: 0
    });
    ui.notifications?.info(demonWb <= 0
      ? `У «${weapon.name}» не задан W.b демона.`
      : `Уже на потолке (W.b×2 = ${demonWb * 2}).`);
    return;
  }

  await actor.update({
    "system.wounds.ablative": result.ablative,
    "system.wounds.ablativeMax": result.ablativeMax,
    [`flags.${FLAG}.${BLOOD_SHIELD_FLAG}`]: result.contribution,
    // Убил в этот Ход (core-13 п.5): тест конца Хода не нужен, штраф сброшен.
    [`flags.${FLAG}.${BLOOD_SHIELD_FED_FLAG}`]: turnMark(globalThis.game?.combat),
    [`flags.${FLAG}.${BLOOD_SHIELD_STREAK_FLAG}`]: 0
  });

  // Карточки Кровавого Щита — результат нажатия кнопки, а не тест: своего
  // броска здесь нет (тест сохранения на конец Хода отыгрывается вручную,
  // см. rules/blood-shield.mjs), поэтому ни Порога, ни строки броска, ни звука.
  await postTestCard(actor, {
    icon: rollIcon("blood", "#8b1a1a"),
    title: "Blood Shield — насытился убийством",
    lines: [
      `<div class="roll-threshold">+${result.granted} аблативных Ран (W.b «${esc(weapon.name)}») → всего <b>${result.ablative}</b> (потолок ${result.cap})</div>`,
      `<div class="roll-threshold" style="opacity:.8;">В Ход без убийства — тест W+0 в конце Хода (бросается сам), −10 за каждый следующий Ход подряд без убийств; провал — щит развеян.</div>`
    ]
  }, { sound: false });
}

/** Нажатие кнопки «Потерять щит» (провален тест сохранения). */
export async function useBloodShieldLose(actor, item) {
  if (!isBloodShieldItem(item) || !actor) return;
  const prevContribution = Number(actor.getFlag(FLAG, BLOOD_SHIELD_FLAG)) || 0;
  const result = bloodShieldLoseAll(actor.system, prevContribution);
  if (!result) return;
  await actor.update({
    "system.wounds.ablative": result.ablative,
    "system.wounds.ablativeMax": result.ablativeMax,
    [`flags.${FLAG}.${BLOOD_SHIELD_FLAG}`]: result.contribution
  });
  await postTestCard(actor, {
    icon: rollIcon("blood", "#8b1a1a"),
    title: "Blood Shield — щит развеян",
    lines: [`<div class="roll-threshold">Все аблативные Раны Blood Shield потеряны.</div>`]
  }, { sound: false });
}

/** Кнопки на листе предмета — пусто, если это не Blood Shield или нет актора. */
export function bloodShieldButtonHtml(item, actor) {
  if (!isBloodShieldItem(item) || !actor) return "";
  const contribution = Number(actor.getFlag(FLAG, BLOOD_SHIELD_FLAG)) || 0;
  return `<div class="blood-shield-panel">
    <div class="blood-shield-status">Аблативные Раны Blood Shield: <b>${contribution}</b></div>
    <button type="button" class="blood-shield-kill-btn" data-item-id="${item.id}">
      ${rollIcon("blood","#8b1a1a")}Насытился убийством
    </button>
    ${contribution > 0 ? `<button type="button" class="blood-shield-lose-btn" data-item-id="${item.id}">
      ${rollIcon("skull","#5a4a30")}Потерять щит (провален тест)
    </button>` : ""}
  </div>`;
}
