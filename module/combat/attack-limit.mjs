// module/combat/attack-limit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Лимит Атак за Ход (стр. 12, wdbc-x1nz.2.30): «Персонаж может совершать
//  только одну Атаку в свой Ход». Экономика действий (action-economy.mjs)
//  сама по себе не мешала бы взять два Полудействия «Стандартная Атака»
//  подряд одним Ходом, пока хватает ОД — только этот отдельный счётчик и
//  мешает.
//
//  Хранится flags.warhammer-dbc.attackActionsThisTurn (число — НЕ путать с
//  attackedThisTurn, rules/turn-flags.mjs: тот список ОРУЖИЯ для вопроса
//  Мэн-Гош «чем бил в прошлый Ход», этот — счётчик самих действий-Атак).
//  Сбрасывается тем же тактом, что и остальные счётчики «до начала следующего
//  своего Хода» (TURN_SCOPED_FLAGS, action-economy.mjs::resetActionEconomy).
//
//  Определение «Атака» здесь — ровно клик кнопки «Бросок!» диалога атаки
//  (sheets/attack/dialog.mjs): пара Обеих Рук считается ОДНИМ таким кликом
//  (книга: «одно действие на две атаки», wdbc-3jlm), поэтому дуал-вилд не
//  задваивает счётчик сам по себе — canTakeAttackAction/takeAttackAction
//  вызываются диалогом один раз на подтверждение, до развилки на вторую руку.
//  Пересчёты уже брошенной атаки (сдвиг места попадания, Горжет, переброс за
//  Очко Судьбы — кнопки на уже готовой карточке, hooks.mjs) идут в обход
//  этого диалога и лимит не трогают: это не новая Атака, а правка исхода
//  прежней. Свободная Атака (Реакция вне своего Хода) и атаки Техники/HUD
//  тоже не проходят через этот диалог — те книга явно выводит из-под лимита
//  («некоторые способности позволяют... атаковать вне своего Хода»).
// ════════════════════════════════════════════════════════════════════════════

import { isEncounterActive, hasActionEconomy } from "./action-economy.mjs";
import { determinationToFightExtraAttack } from "../rules/determination-to-fight.mjs";
import { cogitorAccelAttackBonus } from "../rules/cogitor-accel.mjs";
import { flyingKickAttackBonus } from "../rules/pugilist-talents.mjs";
import { multipleArmsAttackBonus } from "../rules/hands.mjs";
import { dendriteFocusAttackBonus } from "../rules/mechadendrites.mjs";
import { ruleGate, flushRuleNote, dropRuleNote } from "../rules/rule-gate.mjs";

const FLAG_SCOPE = "warhammer-dbc";
const FLAG_KEY = "attackActionsThisTurn";

/**
 * Лимит Атак за Ход — 1, Решительность Сражаться при отрицательных Ранах
 * поднимает до 2 (стр. 62), плюс ручная ГМ-надбавка system.attackLimitBonus
 * (wdbc-6rj) — редактируется прямо на листе, для исключений без своей записи
 * Конструктора.
 */
export function attackActionLimit(actor, { dendriteFocus = false, celerity = true } = {}) {
  return 1 + (determinationToFightExtraAttack(actor) ? 1 : 0)
    // ЭФМ Стремительность (core стр. 379): по Атаке за активацию, только рукопашной или метательной. Прочим атакам
    // прибавка — лишь уже занятые ею места: иначе удар, а за ним выстрел отклонялись бы, а выстрел, а за ним удар — нет.
    + (Number(actor?.getFlag?.(FLAG_SCOPE, celerity ? "celerityAttacks" : "celerityAttacksUsed")) || 0)
    + (Number(actor?.system?.attackLimitBonus) || 0)
    + flyingKickAttackBonus(actor)
    + cogitorAccelAttackBonus(actor)
    // Сосредоточение на мехадендритах — «считается имеющим Multiple Arms (X)»: заменяет, а не складывается.
    + Math.max(multipleArmsAttackBonus(actor), dendriteFocusAttackBonus(actor, { assumeFocus: dendriteFocus }));
}

/**
 * Хватит ли лимита ещё на одну Атаку в этом Ходу — вне боя лимит не считается вовсе.
 * dendriteFocus — эта атака объявляет сосредоточение на мехадендритах (окно атаки).
 */
export function canTakeAttackAction(actor, { dendriteFocus = false, celerity = true } = {}) {
  if (!isEncounterActive() || !hasActionEconomy(actor)) return true;
  const used = Number(actor.getFlag(FLAG_SCOPE, FLAG_KEY)) || 0;
  return used < attackActionLimit(actor, { dendriteFocus, celerity });
}

// ── Многорукий (стр. 108): «дополнительную атаку как часть одного действия за каждую пару
// рук» (отчёт игрока 25.12). Платная атака открывает «действие» на {left: пар сверх первой,
// ap: его цена, weapons: чем уже били}; атака другим оружием, не дороже открытого действия,
// идёт в него без ОД. Срок — до начала следующего своего Хода (rules/turn-flags.mjs).
const ARMS_PAIR_FLAG = "armsPairAction";

/** Войдёт ли эта атака в уже оплаченное действие другой парой рук (apCost — её собственная цена). */
export function armsPairFreeAttack(actor, item, apCost) {
  if (!isEncounterActive() || !hasActionEconomy(actor)) return false;
  const st = actor.getFlag?.(FLAG_SCOPE, ARMS_PAIR_FLAG);
  return !!st && (Number(st.left) || 0) > 0 && !(st.weapons ?? []).includes(item?.id)
    && (Number(apCost) || 0) <= (Number(st.ap) || 0);
}

/** Запомнить атаку для Многорукого: free — вошла в открытое действие, иначе открывает новое. */
export async function recordArmsPairAttack(actor, item, { free = false, ap = 0, offItem = null } = {}) {
  if (!isEncounterActive() || !hasActionEconomy(actor)) return;
  const ids = [item?.id, offItem?.id].filter(Boolean);
  const st = actor.getFlag?.(FLAG_SCOPE, ARMS_PAIR_FLAG);
  if (free && st) {
    await actor.setFlag(FLAG_SCOPE, ARMS_PAIR_FLAG, { ...st, left: (Number(st.left) || 0) - 1, weapons: [...(st.weapons ?? []), ...ids] });
    return;
  }
  const left = multipleArmsAttackBonus(actor);
  if (left > 0) await actor.setFlag(FLAG_SCOPE, ARMS_PAIR_FLAG, { left, ap: Number(ap) || 0, weapons: ids });
  else if (st) await actor.unsetFlag(FLAG_SCOPE, ARMS_PAIR_FLAG);
}

/**
 * Засчитать Атаку в счётчик Хода — вызывать РОВНО ОДИН раз на подтверждённый клик «Бросок!».
 * celerity — атака годится для ЭФМ Стремительности (рукопашная, метательная): сперва занимает её место.
 */
export async function takeAttackAction(actor, { celerity = true } = {}) {
  if (!isEncounterActive() || !hasActionEconomy(actor)) return;
  const used = Number(actor.getFlag(FLAG_SCOPE, FLAG_KEY)) || 0;
  await actor.setFlag(FLAG_SCOPE, FLAG_KEY, used + 1);
  const taken = Number(actor.getFlag(FLAG_SCOPE, "celerityAttacksUsed")) || 0;
  if (celerity && taken < (Number(actor.getFlag(FLAG_SCOPE, "celerityAttacks")) || 0))
    await actor.setFlag(FLAG_SCOPE, "celerityAttacksUsed", taken + 1);
  // Атака вопреки лимиту состоялась — теперь пометка в чат (attackLimitGate её отложил).
  await flushRuleNote(actor);
}

/**
 * Лимит Атак с «Строгостью правил» (rules/rule-gate.mjs, фидбек 27.12 п. 4): лимит исчерпан — в мягком
 * режиме Атака идёт вопреки правилу (с пометкой в чате). false — отказ, вызывающая сторона пишет свой.
 */
export async function attackLimitGate(actor, opts = {}) {
  dropRuleNote(actor);
  // Пометка — только когда Атака дошла до счётчика (takeAttackAction): окно атаки может отказать позже.
  return canTakeAttackAction(actor, opts) || ruleGate(actor, "Лимит Атак за этот Ход исчерпан (стр. 12)", { defer: true });
}
