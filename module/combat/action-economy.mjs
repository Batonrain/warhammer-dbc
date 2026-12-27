// module/combat/action-economy.mjs
// ════════════════════════════════════════════════════════════════════════
//  Экономика действий в бою (стр. 12, «Действия»): 2 Очка Действия (ОД) и
//  1 Реакция в начале своего Хода, тратятся Полудействием (1 ОД)/Полным
//  действием (2 ОД)/Реакцией (1 Реакция), Свободное действие бесплатно.
//  Пул восполняется полностью каждый Ход и не тратится вне активного
//  Encounter (game.combat.started === false — свободная, неограниченная
//  игра "на словах", как во всей остальной системе).
//
//  Хранимые поля — module/data/actor/_creature.mjs:
//    system.actionPoints.{value,max}
//    system.reactions.{value,max,defenseValue,defenseMax,strangeValue}
//  strangeValue — «странная» Реакция Таланта Strange Technique: тратится только на
//  атаки вроде хвоста/мехадендритов (spendReaction strange:true), максимум не хранится —
//  читается с самого Таланта (effectiveStrangeReactionMax).
//  .max — база (2 ОД / 1 Реакция) + надбавка ActiveEffect Таланта (ключи
//  зарегистрированы в constants/effect-keys.mjs, фаза "initial" — Foundry
//  прибавляет их к схемному умолчанию ДО того, как это читает функция ниже).
//  defenseMax — та же надбавка, но для доп. Реакций, тратящихся ТОЛЬКО на
//  Избегание (Уклонение/Парирование) и расходуемых раньше универсальных;
//  Стойка добавляет к ней ситуативно, см. resetActionEconomy.
//
//  Стойка (Агрессивная теряет 1 Реакцию в конце Хода, Защитная даёт +1
//  Реакцию только на Избегание) читается из system.meleeStance при каждом
//  сбросе/окончании Хода — она персистентна на акторе, но может меняться
//  каждый Ход (module/sheets/attack-dialog.mjs), поэтому НЕ запекается в
//  хранимое defenseMax постоянно: это привело бы к накоплению задвоенного
//  бонуса при повторных сбросах. См. MELEE_STANCES.*.reactionRule ниже.
// ════════════════════════════════════════════════════════════════════════

import { MELEE_STANCES } from "../constants/combat.mjs";
import { DEVOURER_OF_TIME_AP_DEBT_FLAG, apAfterDevourerDebt } from "./devourer-of-time.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { determinationToFightApBonus } from "../rules/determination-to-fight.mjs";
import { isStunnedOrDazed } from "../rules/predicates.mjs";
import { rageBlocksMental } from "../rules/rage.mjs";
import { LOGIS_REACTION_FLAG, logisReactionPool } from "../rules/logis-phase2.mjs";
import { shockApLocked, shockHalfAction } from "../rules/shock.mjs";
import { turnStartFlagClears, turnStartAttackCarryOver, turnStartSqueezeCarryOver } from "../rules/turn-flags.mjs";
import { rollLegacyChangeBonus, tickLegacyExcessBoost } from "../rules/legacy-weapon.mjs";
import { implantDisrupted, mentalApCost } from "../rules/bone-head.mjs";
import { apBarred, mentalApOf, MENTAL_AP_FLAG } from "../rules/psy-body.mjs";
import { hasDodgeTalent } from "../rules/dodge-talents.mjs";
import { strangeReactionMax } from "../rules/melee-talents.mjs";
import { ringingBellOf, BELL_RANG_FLAG } from "../rules/lost-hope-bell.mjs";
import { tempormortisActionReason } from "../rules/tempormortis.mjs";
import { tempormortisSlowing } from "./tempormortis.mjs";
import { isLashed, harbingerPr, controlBlocksMental } from "../rules/actor-control.mjs";
import { ruleGate, rulesSoft } from "../rules/rule-gate.mjs";

/** Типы акторов, несущих экономику действий (общая часть — _creature.mjs). */
export const ACTION_ECONOMY_ACTOR_TYPES = ["character", "daemon", "demonPrince", "minion", "horde"];

/**
 * Идёт ли сейчас Ход этого актора. Сравнение по документу, по uuid и — для
 * связанного токена — по id мирового актора: в Encounter лежит токен-актор,
 * а вызывающая сторона может держать мирового (и наоборот).
 */
export function isOwnTurn(actor) {
  const cur = game.combat?.combatant;
  const other = cur?.actor;
  if (!actor || !other) return false;
  if (other === actor || (other.uuid && other.uuid === actor.uuid)) return true;
  return !!actor.id && !actor.isToken && !other.isToken && cur.actorId === actor.id;
}

export function hasActionEconomy(actor) {
  return ACTION_ECONOMY_ACTOR_TYPES.includes(actor?.type);
}

/** Настройка мира «Очки Действия (ОД) в бою»: выключена — ОД не проверяются и не списываются, Реакции считаются как обычно. */
export const ACTION_POINTS_SETTING = "actionPointsInCombat";

/** Считаются ли ОД (сбой чтения настройки — умолчание, включено). */
export function actionPointsOn() {
  try { return globalThis.game.settings.get("warhammer-dbc", ACTION_POINTS_SETTING) !== false; }
  catch { return true; }
}

/** Активен ли Encounter — вне него экономика действий не расходуется вовсе. */
export function isEncounterActive() {
  return !!game.combat?.started;
}

/** Стойка актора → доп. Реакция «только на Избегание» в этом Ходу (Защитная, стр. 15). */
function stanceDefenseReactionBonus(actor) {
  const stance = actor.system?.meleeStance || "standard";
  return MELEE_STANCES[stance]?.reactionRule?.grantDefenseReaction ? 1 : 0;
}

/** Стойка актора теряет 1 Реакцию в конце своего Хода (Агрессивная, стр. 15)? */
function stanceLosesReactionAtTurnEnd(actor) {
  const stance = actor.system?.meleeStance || "standard";
  return !!MELEE_STANCES[stance]?.reactionRule?.loseReactionAtTurnEnd;
}

/**
 * Максимум доп. Реакций «только на Избегание» ДЛЯ ЭТОГО Хода: хранимая
 * надбавка (Талант) + ситуативный бонус текущей Стойки. Только для отображения
 * на листе (character-context.mjs) — resetActionEconomy сама пишет это же
 * значение в defenseValue при сбросе, отдельно хранить его не нужно.
 */
export function effectiveDefenseReactionMax(actor) {
  return (Number(actor.system?.reactions?.defenseMax) || 0) + stanceDefenseReactionBonus(actor);
}

/** Максимум «странных» Реакций (Странная Техника, rules/melee-talents.mjs). */
export function effectiveStrangeReactionMax(actor) {
  return strangeReactionMax(actor);
}

/**
 * Максимум ОД ДЛЯ ЭТОГО Хода: хранимая надбавка (ActiveEffect) + динамический
 * бонус текущего состояния (Determination To Fight/Решительность Сражаться,
 * wdbc-1rno: +1 ОД при отрицательных Ранах) — тот же приём, что
 * effectiveDefenseReactionMax у Стойки, не запекается в хранимое поле.
 * Подавленный (стр. 33, min 1) применяется ПОВЕРХ этого — см. resetActionEconomy.
 */
export function effectiveActionPointsMax(actor) {
  return (Number(actor.system?.actionPoints?.max) || 0) + determinationToFightApBonus(actor);
}

/**
 * Восполнить ОД/Реакции актора до максимума — вызывается в начале ЕГО Хода
 * (hooks.mjs, updateCombat). Сама надбавка defenseMax от Стойки считается
 * заново каждый раз, а не копится в хранимом поле (см. заголовок файла).
 */
/** Сколько ОД в начале Хода стоит поддержание: максимум по поддерживаемым силам (half 1, full 2). */
export function sustainUpkeepAp(actor) {
  const cost = { half: 1, full: 2 };
  return [...(actor?.items ?? [])].reduce((m, i) =>
    (i?.type === "psychicPower" && i.system?.isSustained ? Math.max(m, cost[i.system?.sustainAction] ?? 0) : m), 0);
}

export async function resetActionEconomy(actor) {
  if (!hasActionEconomy(actor)) return;
  const sys = actor.system;
  // Стр. 12, wdbc-x1nz.2.26: Врасплох — «пропускает свой первый Раунд боя и
  // не получает Реакции в этот Раунд». Реакции на этот момент уже обнулены
  // (conditionApplyFields — на случай, если враги действуют раньше носителя в
  // порядке Инициативы), а здесь — тот же абсолютный запрет (0 ОД и 0
  // Реакций), что у Оглушения/Без сознания ниже, ПЛЮС одноразовое снятие
  // самого Состояния: единственный их Ход, пока оно висит, — как раз тот
  // «первый Раунд», который они пропускают.
  const surprised       = !!sys.conditions?.surprised;
  // Стр. 30-31: Оглушение/Ступор и Без сознания (wdbc-r5o7.7: «не может
  // совершать Действия и Реакции», тот же абсолютный запрет, что и у
  // Оглушения — не через isStunnedOrDazed, у Без сознания это СВОЙ пункт
  // книги, не производный от Беспомощности выше) — абсолютный запрет (0),
  // сильнее ограничения Подавленного ниже (min 1).
  // Шок «Замер от ужаса» (стр. 53, строка 61–80): «не может совершать никаких
  // действий, пока не оправится» — тот же абсолютный запрет.
  const apLocked       = isStunnedOrDazed(actor) || !!sys.conditions?.unconscious || surprised
                         || shockApLocked(actor);
  // Стр. 33: Подавленный персонаж в укрытии имеет только 1 ОД в свой Ход
  // («в укрытии» не проверяем — тот же приём, что у штрафа BS в диалоге
  // атаки: считаем по самому факту Подавления).
  // Шок «ошеломлён» (стр. 53, строка 1–20): «только одно Полудействие в свой
  // следующий Ход» — то же ограничение в 1 ОД; флаг гасит реестр turn-flags.
  // Крит «только одно Полудействие в следующий Ход» (core-14 п.4, rules/crit-penalties.mjs) — то же.
  const critHalf       = (Number(actor.getFlag?.("warhammer-dbc", "critHalfActionTurns")?.turns) || 0) > 0;
  // Плеть Подчинения: «только одно полудействие в Ход, не имеет реакций» (rules/actor-control.mjs).
  const lashed         = isLashed(actor);
  const apMaxBase      = apLocked ? 0 : (sys.conditions?.pinned || shockHalfAction(actor) || critHalf || lashed)
    ? Math.min(1, effectiveActionPointsMax(actor))
    : effectiveActionPointsMax(actor);
  // Пожиратель Времени (wdbc-xzfp): «теряют полудействие» — долг, записанный
  // на доп. Ходе чемпиона, снимается с ЭТОГО Хода жертвы; сам флаг гасит
  // реестр rules/turn-flags.mjs ниже, в том же update.
  const devourerDebt   = Number(actor.getFlag?.("warhammer-dbc", DEVOURER_OF_TIME_AP_DEBT_FLAG)) || 0;
  // Поддержание психосил (книга стр. 289, core-5 п.7а): самое требовательное из поддержаний —
  // полудействие (1 ОД) или полное (2 ОД) — списывается в начале Хода; не складываются.
  const apMax          = Math.max(0, apAfterDevourerDebt(apMaxBase, devourerDebt) - (apLocked ? 0 : sustainUpkeepAp(actor)));
  const reactMax       = apLocked || lashed ? 0 : (Number(sys.reactions?.max) || 0);
  const defenseMaxBase = Number(sys.reactions?.defenseMax) || 0;
  const defenseBonus   = stanceDefenseReactionBonus(actor);
  // Доп. Реакции «только на Избегание» — тоже Реакции: запрет выше
  // распространяется и на них, не только на универсальный пул.
  // Предвестник: +½PR (▲) Реакций только на Избегание.
  const defenseMax     = apLocked || lashed ? 0 : defenseMaxBase + defenseBonus + Math.ceil(harbingerPr(actor) / 2);
  const strangeMax     = apLocked || lashed ? 0 : effectiveStrangeReactionMax(actor);

  // Один update на всё (значения + снятие флагов через -=): каждая отдельная
  // запись — это раунд-трип в базу и полный re-render листов/токенов у всех
  // клиентов; на смене хода их было до трёх. Ничего не изменилось — ноль.
  const upd = {};
  if ((Number(sys.actionPoints?.value) || 0) !== apMax) upd["system.actionPoints.value"] = apMax;
  if ((Number(sys.reactions?.value) || 0) !== reactMax) upd["system.reactions.value"] = reactMax;
  if ((Number(sys.reactions?.defenseValue) || 0) !== defenseMax)
    upd["system.reactions.defenseValue"] = defenseMax;
  if ((Number(sys.reactions?.strangeValue) || 0) !== strangeMax)
    upd["system.reactions.strangeValue"] = strangeMax;
  // Флаги, живущие «до начала следующего своего Хода», гасятся ОДНИМ циклом по
  // реестру (wdbc-5uae.1, rules/turn-flags.mjs) — раньше каждый был вписан
  // сюда отдельной строкой по имени. Срок жизни метки это её свойство, и
  // хранится он теперь при метке, а не списком в чужом файле: новая метка
  // такого срока добавляется строкой в реестр и здесь ничего дописывать не
  // надо. Патч вливается в общий update — по-прежнему один раунд-трип на всё.
  Object.assign(upd, turnStartFlagClears(actor));
  // Список «чем атаковал» не гасится, а переезжает на Ход назад: Мэн-Гош
  // спрашивает про ПРЕДЫДУЩИЙ Ход (rules/turn-flags.mjs).
  Object.assign(upd, turnStartAttackCarryOver(actor));
  // Сжать в Борьбе (стр. 12): накопленное за Ход Атакующего — штраф на этот Ход.
  Object.assign(upd, turnStartSqueezeCarryOver(actor));
  // Врасплох потрачен — это и был тот единственный Ход, который они по книге
  // пропускают (см. комментарий у apLocked выше).
  if (surprised) upd["system.conditions.surprised"] = false;
  // Наследие Перемен, Оружие Наследия (wdbc-1rno.35, История 9, стр. 427):
  // «В начале каждого Хода бросьте 2d5» — свежий бросок каждый раз ЗАМЕНЯЕТ
  // прошлый, поэтому не через общий реестр turn-flags.mjs (та только гасит,
  // см. rules/legacy-weapon.mjs::rollLegacyChangeBonus).
  // Обычная запись, не «-=»: значение ЗАМЕНЯЕТСЯ каждый Ход (свежим броском
  // или null, если подходящего оружия больше нет) — сторож test/rules/
  // turn-flags.test.mjs запрещает ручное «-=» здесь именно потому, что оно
  // для флагов, которые только ГАСНУТ, не переписываются заново.
  const legacyChange = await rollLegacyChangeBonus(actor);
  if (legacyChange || actor.getFlag?.("warhammer-dbc", "legacyChangeBonus")) {
    upd["flags.warhammer-dbc.legacyChangeBonus"] = legacyChange;
  }
  if (Object.keys(upd).length) await actor.update(upd);
  // Перебор, Оружие Наследия (wdbc-1rno.35, стр. 427): буст держится
  // ½Inf.b(окр.▲) Ходов ВЛАДЕЛЬЦА — тикает своим отдельным update (флаг
  // ставится/гасится setFlag/unsetFlag сам), не через общий upd/реестр
  // turn-flags.mjs (тот гасит «до следующего Хода», этот считает Ходы).
  await tickLegacyExcessBoost(actor);
}

/**
 * Карточка начала Хода (wdbc-qjnk): игрок сейчас узнаёт «сколько у меня ОД»
 * только зайдя на вкладку листа посреди боя — эта карточка говорит прямо в
 * чат сразу после resetActionEconomy (hooks.mjs, updateCombat), пока данные
 * уже свежие (actor.update мутирует документ синхронно до персиста).
 */
export async function postTurnStartCard(actor) {
  if (!hasActionEconomy(actor)) return;
  const ap    = actor.system.actionPoints ?? {};
  const react = actor.system.reactions ?? {};
  await postTestCard(actor, {
    icon: rollIcon("run", "#4dffa6"), title: `${esc(actor.name)} — Начало Хода`,
    lines: [`<div class="roll-threshold">${actionPointsOn() ? `ОД <b>${Number(ap.value) || 0}</b>/${Number(ap.max) || 0} · ` : ""}Реакции <b>${Number(react.value) || 0}</b>/${Number(react.max) || 0}</div>`]
  }, { sound: false });
}

/**
 * Применить конец Хода актора (до перехода к следующему в порядке
 * Инициативы) — сейчас единственный эффект: Агрессивная Стойка теряет
 * 1 Реакцию, а если терять было нечего — актор считается «раскрытым»
 * (attack-dialog.mjs добавляет +20 атакующим по нему до его следующего Хода).
 */
export async function applyTurnEndStanceEffects(actor) {
  if (!hasActionEconomy(actor) || !stanceLosesReactionAtTurnEnd(actor)) return;
  const value = Number(actor.system.reactions?.value) || 0;
  if (value > 0) {
    await actor.update({ "system.reactions.value": value - 1 });
  } else {
    await actor.setFlag("warhammer-dbc", "exposedAggressive", true);
  }
}

/**
 * Aim Focus/Фокус на Прицеле (wdbc-1rno.5, rules/aim-focus.mjs): «до конца
 * его следующего Хода» — на конце Хода, где было объявлено ("pending"),
 * взводится на один Ход вперёд ("armed"); на конце СЛЕДУЮЩЕГО Хода (уже
 * "armed") снимается вместе с самим Прицеливанием. Тот же такт, что
 * applyTurnEndStanceEffects — hooks.mjs зовёт обе на конце Хода актора.
 */
export async function applyAimFocusTurnEnd(actor) {
  const state = actor?.getFlag?.("warhammer-dbc", "aimFocusExtended");
  if (state === "pending") {
    await actor.setFlag("warhammer-dbc", "aimFocusExtended", "armed");
  } else if (state === "armed") {
    await actor.unsetFlag("warhammer-dbc", "aimFocusExtended");
    if (actor.system?.aiming && actor.system.aiming !== "none") {
      await actor.update({ "system.aiming": "none" });
    }
  }
}

/**
 * ОД костюм действия → стоимость в ОД (стр. 12: Полудействие/Полное
 * действие/Свободное — и Длительное/Расширенное, книжно тоже 2 ОД за Ход,
 * см. combat/sustained-action.mjs).
 */
export function apCostForActionType(actionType) {
  if (actionType === "Полное действие")      return 2;
  if (actionType === "Полудействие")         return 1;
  if (actionType === "Длительное действие")  return 2;
  if (actionType === "Расширенное действие") return 2;
  return 0; // Свободное действие и всё непризнанное — бесплатно
}

/**
 * Состояние, запрещающее это Действие/Реакцию ПРЯМО СЕЙЧАС, — подпись
 * причины («Оглушён»), либо "" (не запрещено).
 *
 * wdbc-x1nz.2.87 («Раны и Урон» → «Статусы»): Оглушённый/в Ступоре/Без
 * сознания «не может совершать Действия и Реакции». resetActionEconomy
 * ставит им 0 ОД/Реакций только в начале СВОЕГО Хода — Состояние,
 * наложенное критом в чужой Ход (или в собственный, с остатком ОД), до
 * этого момента ничего не отнимало: оглушённый тут же Уклонялся. Здесь —
 * запрет в любой момент, по самому Состоянию, а не по пустому пулу.
 *
 * wdbc-x1nz.2.88 («Статусы»): «Беспомощный персонаж не может совершать
 * Физические действия» — решение владельца: метка physical у точки траты.
 * Трёхзначная, а не булева:
 *   physical:true  — явно телесное (Движение, атака, Борьба...);
 *   physical:false — явно не-физическое (Командование голосом, психический
 *                    ритуал, тест Восприятия) — Беспомощному разрешено;
 *   не указано     — для ЗАПРЕТА Беспомощному считается физическим (по книге
 *                    телесно почти всё: атаки, Избегания, встречные тесты —
 *                    core.json, Сжать/Проклятие Удачи называют их прямо).
 * Калечащее (_maybeTriggerCrippling) при этом по-прежнему считает ТОЛЬКО
 * явное physical:true: там ошибка наносит урон, и решение «не угадывать
 * природу безымянной траты» (см. комментарий у _maybeTriggerCrippling)
 * остаётся в силе. Асимметрия намеренная: лишний запрет связанному паутиной
 * снимает сам ГМ (выключив Encounter/Состояние), лишний урон — уже нанесён.
 *
 * Без сознания даёт производное helpless (rules/character.mjs), но проверяется
 * первым — у него полный запрет, physical:false его не обходит.
 */
export function actionBlockReason(actor, { physical } = {}) {
  const c = actor?.system?.conditions ?? {};
  if (c.unconscious) return "Без сознания";
  if (c.stunned)     return "Оглушён";
  if (c.dazed)       return "в Ступоре";
  if (shockApLocked(actor)) return "замер от ужаса (Шок)";
  if (c.helpless && physical !== false) return "Беспомощен (не может совершать Физические действия)";
  // Ярость (Frenzy): «не может совершать Ментальные действия и общаться иначе,
  // чем нечленораздельными воплями». physical:false — как раз Ментальное/голосовое
  // (Командование, психический ритуал, тест I, ментальная Реакция псайкера).
  // Холодная Ярость запрет снимает. Sahara focused-wrath-20-bs, п.2.
  if (physical === false && controlBlocksMental(actor)) return "под контролем (Ментальные действия недоступны)";
  if (physical === false && rageBlocksMental(actor)) return "в Ярости (Ментальные действия и речь недоступны; снимает Холодная Ярость)";
  return "";
}

/**
 * Отказ ТОЛЬКО тратам ОД (не Реакциям): Темпормортис (core стр. 256) откладывает
 * «атаку и все остальные действия» замедленного до конца следующего Хода
 * держащего; Избегания книга лишь штрафует (−10, rules/tempormortis.mjs).
 */
export function apDelayReason(actor) {
  return tempormortisActionReason(tempormortisSlowing(actor));
}

/** Уведомление об отказе по Состоянию — одна строка для ОД и Реакций. */
function warnBlocked(actor, reason, what) {
  globalThis.ui?.notifications?.warn?.(`⚠️ ${actor?.name ?? "Персонаж"}: ${reason} — ${what} невозможно (стр. 43, «Статусы»).`);
}

/**
 * Хватит ли ОД на действие — вне Encounter экономика не проверяется вовсе.
 * physical — см. actionBlockReason выше. cost 0 (Свободное действие и
 * формальные нулевые вызовы, напр. Натиск до броска) Состояниями не гейтится:
 * эти вызовы ничего не списывают, а ОД на действие потом спишет настоящая трата.
 */
/**
 * Цена траты ОД для этого актора. BONE-Head Огрина со сбитым имплантом
 * (поле Haywire 3+, rules/bone-head.mjs): ментальное действие
 * (physical:false) — вдвое. sustained — Ход Длительного действия: у него при
 * сбое удлиняется срок (combat/sustained-action.mjs), а не цена Хода.
 */
export function effectiveApCost(actor, cost, { physical, sustained = false } = {}) {
  if (sustained || physical !== false) return Number(cost) || 0;
  return mentalApCost(cost, { physical, disrupted: implantDisrupted(actor) });
}

/**
 * Полное Движение (core, «Действия Движения»; Sahara task-5003): «перемещается
 * до SPD×2, после чего может совершить любое полудействие, не являющееся
 * атакой». Полное Движение списывает оба ОД (это Полное действие), а это
 * полудействие — отдельная метка, не +1 ОД: обычное ОД ушло бы и на атаку.
 * Ставит её combat/movement-actions.mjs::declareFullMove, гасит первая трата
 * ровно в 1 ОД без attack:true, когда своих ОД уже нет; живёт до начала
 * следующего своего Хода (rules/turn-flags.mjs).
 */
export const FULL_MOVE_HALF_FLAG = "fullMoveHalfAction";

function fullMoveHalfCovers(actor, paid, attack) {
  return !attack && paid === 1 && !!actor?.getFlag?.("warhammer-dbc", FULL_MOVE_HALF_FLAG);
}

/**
 * Помеха тестам полудействия после Полного Движения (та же книга): метка
 * fullMoveDisadvantage стоит, и идёт СВОЙ Ход — тест в чужой Ход (Избегание,
 * встречный тест) к этому полудействию не относится. Окно теста Навыка/
 * Характеристики (sheets/roll-window/test-window.mjs) ставит по ней
 * Помеху заранее; Карабканье/Прыжок/Плавание берут её сами (movement-actions.mjs::_d100).
 */
export function fullMoveHindranceActive(actor) {
  if (!actor?.getFlag?.("warhammer-dbc", "fullMoveDisadvantage")) return false;
  return isEncounterActive() && isOwnTurn(actor);
}

export function canSpendActionPoints(actor, cost, { physical, sustained = false, attack = false } = {}) {
  if (!cost || !isEncounterActive() || !hasActionEconomy(actor)) return true;
  if (actionBlockReason(actor, { physical }) || apDelayReason(actor)) return false;
  // ОД выключены настройкой: запреты Состояний выше остаются, количество не считается.
  if (!actionPointsOn()) return true;
  const paid = effectiveApCost(actor, cost, { physical, sustained });
  // Приготовленный Разум: ОД на Ментальные действия физическому и атаке не служит.
  return (Number(actor.system.actionPoints?.value) || 0) - apBarred(actor, { physical, attack }) >= paid || fullMoveHalfCovers(actor, paid, attack);
}

/**
 * Калечащее (стр. 168, Крит. свойство оружия «Crippling/Калечащее»,
 * wdbc-r5o7.5): рана хранится в system.crippledWounds (combat/damage.mjs::
 * _applyCrippling) и наносит непоглощаемый урон, «когда оба ОД в этот Ход
 * ушли на физические действия» — раньше только кнопкой в чате
 * (wh-crippling-trigger-btn, жать вручную «когда вспомнили»), здесь —
 * автоматически, по факту накопления physicalApSpentThisTurn до максимума
 * ОД актора (effectiveActionPointsMax — та же цифра, что видит игрок в
 * счётчике ОД, с учётом Решительности Сражаться/Подавленного).
 *
 * «Физическое действие» книга не определяет списком — вызывающая сторона
 * помечает это сама через spendActionPoints(actor, cost, {physical:true}).
 * Помечены однозначно телесные действия — Движение (Полудействие/Натиск/
 * Бег/Отход, movement-actions.mjs) и сама атака (attack-dialog.mjs).
 * НЕ помечены как физические (решение зафиксировано здесь, не молча):
 * Поклон Публике (bow-to-audience.mjs) и Духовный Разговор (spirit-talk.mjs)
 * — оба тратят ОД на тест Восприятия/психический ритуал, а не на телесное
 * усилие раненой конечностью; общая кнопка «потратить ОД без своей кнопки»
 * (.ae-spend-btn, sheets/tabs/combat.mjs) и Отскок (.ae-recoil-bonus-btn,
 * там же) не помечены, потому что представляют произвольное действие игрока
 * без уточнения его природы — угадывать «физическое оно или нет» значило
 * бы либо занижать, либо задваивать урон без основания в тексте.
 */
async function _maybeTriggerCrippling(actor, cost) {
  const wounds = actor.system?.crippledWounds;
  if (!wounds?.length) return;
  if (actor.getFlag("warhammer-dbc", "cripplingTriggeredThisTurn")) return;
  const spent = (Number(actor.getFlag("warhammer-dbc", "physicalApSpentThisTurn")) || 0) + cost;
  if (spent < effectiveActionPointsMax(actor)) {
    await actor.setFlag("warhammer-dbc", "physicalApSpentThisTurn", spent);
    return;
  }
  await actor.update({
    "flags.warhammer-dbc.physicalApSpentThisTurn": spent,
    "flags.warhammer-dbc.cripplingTriggeredThisTurn": true
  });
  const { applyCripplingTrigger } = await import("./damage.mjs");
  for (const w of wounds) {
    await applyCripplingTrigger(actor, Number(w.rating) || 0, w.locationLabel || w.location || "", w.damageType || "");
  }
}

/**
 * Прицеливание (wdbc-1rno.5, module/rules/aiming.mjs): бонус тратится
 * впустую любым действием актора, кроме самого объявления Прицеливания
 * (combat/aiming-action.mjs ставит system.aiming ПОСЛЕ своего же спенда
 * ниже по стеку — на момент этого вызова оно ещё старое/"none", очистка тут
 * не задваивает). Условие «cost» — только реальный (ненулевой) расход;
 * формальные вызовы с cost=0 в других местах кодовой базы не должны молча
 * стирать чужое активное Прицеливание.
 */
export async function _maybeClearAiming(actor) {
  if (actor?.system?.aiming && actor.system.aiming !== "none") {
    await actor.update({ "system.aiming": "none" });
  }
  // Tracking Aim/Прицел на Упреждение (wdbc-1rno.5, rules/tracking-aim.mjs):
  // тот же «любое действие тратит впустую», что у самого Прицеливания.
  if (actor?.getFlag?.("warhammer-dbc", "trackingAimActive")) {
    await actor.unsetFlag("warhammer-dbc", "trackingAimActive");
  }
}

/**
 * Списать ОД, если возможно. Возвращает false, если ОД не хватило (действие
 * не проведено). physical:true — это трата ОД на физическое действие (см.
 * _maybeTriggerCrippling выше) — считается к авто-триггеру Калечащего;
 * physical:false — явно не-физическое (Беспомощному разрешено); не указано —
 * см. actionBlockReason. Отказ по Состоянию сам пишет уведомление с причиной
 * (wdbc-x1nz.2.87/.88) — «не хватает ОД» вызывающей стороны тогда лишь вторит.
 */
export async function spendActionPoints(actor, cost, { physical, sustained = false, attack = false } = {}) {
  // forced — правило обошли по настройке «Строгость правил» (rules/rule-gate.mjs): ОД уходят до нуля, не в минус.
  let forced = false;
  if (!canSpendActionPoints(actor, cost, { physical, sustained, attack })) {
    const gated = cost && isEncounterActive() && hasActionEconomy(actor);
    const reason = gated ? actionBlockReason(actor, { physical }) : "";
    const delay = gated && !reason ? apDelayReason(actor) : "";
    const why = !gated ? "" : reason ? `${reason} — действие невозможно` : delay
      || `не хватает ОД: нужно ${effectiveApCost(actor, cost, { physical, sustained })}, есть ${Number(actor.system.actionPoints?.value) || 0}`;
    if (why && await ruleGate(actor, why)) forced = true;
    else if (reason) warnBlocked(actor, reason, "Действие");
    else if (delay) globalThis.ui?.notifications?.warn?.(`⚠️ ${actor?.name ?? "Персонаж"}: ${delay}.`);
    else if (cost && effectiveApCost(actor, cost, { physical, sustained }) > effectiveActionPointsMax(actor)) {
      const eff = effectiveApCost(actor, cost, { physical, sustained });
      // Про BONE-Head — только когда цену удвоил он; иначе действие просто дороже Хода (Барабанный Магазин: 4 ОД).
      globalThis.ui?.notifications?.warn?.(eff > cost
        ? `⚠️ ${actor?.name ?? "Персонаж"}: BONE-Head, имплант сбоит — ментальное действие вдвое дольше и в один Ход не влезает; проведите его Длительным действием.`
        : `⚠️ ${actor?.name ?? "Персонаж"}: действие стоит ${eff} ОД — больше, чем есть за Ход (${effectiveActionPointsMax(actor)}); проведите его Длительным действием.`);
    }
    if (!forced) return false;
  }
  if (cost && isEncounterActive() && hasActionEconomy(actor)) {
    const value = Number(actor.system.actionPoints?.value) || 0;
    // BONE-Head со сбитым имплантом: ментальное вдвое (проверено выше).
    const paid = effectiveApCost(actor, cost, { physical, sustained });
    if (paid !== cost) globalThis.ui?.notifications?.info?.(`${actor.name}: BONE-Head, имплант сбоит — ментальное действие вдвое дольше (${paid} ОД вместо ${cost}).`);
    cost = paid;
    const barred = apBarred(actor, { physical, attack });
    if (!actionPointsOn()) {
      // Настройка мира: ОД не списываются, остальное («совершил действие») ниже — как обычно.
    } else if (value - barred < paid && !forced) {
      // Своих ОД нет — платит полудействие Полного Движения (проверено в canSpendActionPoints).
      await actor.unsetFlag("warhammer-dbc", FULL_MOVE_HALF_FLAG);
    } else {
      await actor.update({ "system.actionPoints.value": Math.max(0, value - cost), ...(mentalApOf(actor) && !barred ? { [`flags.warhammer-dbc.-=${MENTAL_AP_FLAG}`]: null } : {}) });
    }
    if (physical === true) await _maybeTriggerCrippling(actor, cost);
    // Колокол Утраченной Надежды (снаряжение, core стр. 251): Физическое действие нурглита — звон до начала его следующего Хода.
    if (physical === true && !actor.getFlag?.("warhammer-dbc", BELL_RANG_FLAG) && ringingBellOf(actor)) {
      await actor.setFlag("warhammer-dbc", BELL_RANG_FLAG, true);
    }
    await _maybeClearAiming(actor);
  }
  return true;
}

/**
 * Стр. 12, wdbc-x1nz.2.28: «Одно Действие может вызвать только одну
 * Реакцию» — уже отвечали Реакцией на ЭТО конкретное Действие (attackId,
 * общий у всех кнопок Избегания одной карточки — attack-card.mjs::
 * defenseSection генерирует его один раз на карточку)? Без attackId (вызов
 * не относится к конкретной атаке — например общая кнопка «потратить
 * Реакцию» на листе) гейт не применяется вовсе.
 */
export function hasReactedToAttack(actor, attackId) {
  if (!attackId) return false;
  const ids = actor.getFlag("warhammer-dbc", "reactedAttackIds");
  return Array.isArray(ids) && ids.includes(attackId);
}

/** Пометить attackId как «уже обслужен» — список гасится turn-flags.mjs на начале следующего своего Хода. */
export async function markReactedToAttack(actor, attackId) {
  if (!attackId) return;
  const ids = actor.getFlag("warhammer-dbc", "reactedAttackIds");
  const list = Array.isArray(ids) ? ids : [];
  if (!list.includes(attackId)) await actor.setFlag("warhammer-dbc", "reactedAttackIds", [...list, attackId]);
}

/**
 * Хватит ли Реакции. forDefense — эта Реакция тратится на Избегание
 * (Уклонение/Парирование), поэтому в первую очередь считается доп. пул
 * defenseValue Защитной Стойки, а не только универсальный. attackId — см.
 * hasReactedToAttack выше. physical — как у ОД (actionBlockReason): Реакции
 * по умолчанию телесные (Уклонение/Парирование, Повалить...).
 */
/**
 * Реакция «только на Парирование атак цели» (Книга Битвы Виткиса, rules/vitkis-talents.mjs::bookParryReactionFlag;
 * Sahara 586-961c): флаг актора { value, targets: [{ targetUuid, targetId }] }, до начала следующего своего Хода
 * (rules/turn-flags.mjs). Годится, только когда вызывающий назвал атакующего (parryAgainst) — его зовёт
 * Парирование (combat/defense.mjs::_performParry), не Уклонение.
 */
export const PARRY_ONLY_REACTION_FLAG = "parryOnlyReaction";

function parryOnlyPool(actor, parryAgainst) {
  if (!parryAgainst) return 0;
  const f = actor?.getFlag?.("warhammer-dbc", PARRY_ONLY_REACTION_FLAG);
  const n = Number(f?.value) || 0;
  if (n <= 0) return 0;
  const hit = (f.targets ?? []).some(t => t.targetUuid === parryAgainst.uuid || (!!t.targetId && t.targetId === parryAgainst.id));
  return hit ? n : 0;
}

export function canSpendReaction(actor, { forDefense = false, attackId = "", physical, strange = false, parryAgainst = null, against = null } = {}) {
  if (!isEncounterActive() || !hasActionEconomy(actor)) return true;
  // Оглушение/Ступор/Без сознания/Беспомощный (wdbc-x1nz.2.87/.88): запрет по
  // самому Состоянию в любой момент Раунда, а не только с начала своего Хода.
  if (actionBlockReason(actor, { physical })) return false;
  // Бег (стр. 32): до начала следующего Хода бегущий не может Реакции.
  // Скоростная Внимательность (глава 3): Избегания после Бега остаются (со штрафом, defense.mjs).
  if (actor.getFlag("warhammer-dbc", "running") && !(forDefense && hasDodgeTalent(actor, "speedAwareness"))) return false;
  // Орда («Орды», Действия): Реакции есть, но тратить их она может «только в
  // свой Ход» — на особые действия вроде атаки мехадендритами или Furious
  // Assault. Свободные Атаки, Избегания и прочие ответы в чужой Ход ей закрыты.
  if (actor.type === "horde" && !isOwnTurn(actor)) return false;
  if (hasReactedToAttack(actor, attackId)) return false;
  const universal = Number(actor.system.reactions?.value) || 0;
  const defense    = forDefense ? (Number(actor.system.reactions?.defenseValue) || 0) : 0;
  // «Странная» Реакция (Странная Техника) годится только на странную атаку, не на Избегание.
  const strangePool = strange ? (Number(actor.system.reactions?.strangeValue) || 0) : 0;
  return (universal + defense + strangePool + parryOnlyPool(actor, parryAgainst) + logisReactionPool(actor, against ?? parryAgainst)) > 0;
}

/** Списать Реакцию: сперва ограниченный пул на Избегание (если applicable), потом универсальный. */
export async function spendReaction(actor, { forDefense = false, attackId = "", physical, strange = false, parryAgainst = null, against = null } = {}) {
  if (!canSpendReaction(actor, { forDefense, attackId, physical, strange, parryAgainst, against })) {
    const reason = isEncounterActive() && hasActionEconomy(actor) ? actionBlockReason(actor, { physical }) : "";
    // Обход по «Строгости правил» (rules/rule-gate.mjs): Реакция тратится из общего пула, не ниже нуля.
    if (!await ruleGate(actor, reason ? `${reason} — Реакция невозможна` : reactionDenyText(actor, attackId, forDefense))) {
      if (reason) warnBlocked(actor, reason, "Реакция");
      return false;
    }
  }
  if (!isEncounterActive() || !hasActionEconomy(actor)) return true;

  const defenseValue  = Number(actor.system.reactions?.defenseValue) || 0;
  const strangeValue  = Number(actor.system.reactions?.strangeValue) || 0;
  if (strange && strangeValue > 0) {
    await actor.update({ "system.reactions.strangeValue": strangeValue - 1 });
  } else if (parryOnlyPool(actor, parryAgainst) > 0) {
    // Самый узкий пул — первым (как defenseValue раньше универсального).
    const f = actor.getFlag("warhammer-dbc", PARRY_ONLY_REACTION_FLAG);
    await actor.setFlag("warhammer-dbc", PARRY_ONLY_REACTION_FLAG, { ...f, value: (Number(f.value) || 0) - 1 });
  } else if (logisReactionPool(actor, against ?? parryAgainst) > 0) {
    // Логис Пророчество: «+1 Реакция, которую может тратить только против действий цели».
    const f = actor.getFlag("warhammer-dbc", LOGIS_REACTION_FLAG);
    await actor.setFlag("warhammer-dbc", LOGIS_REACTION_FLAG, { ...f, value: (Number(f.value) || 0) - 1 });
  } else if (forDefense && defenseValue > 0) {
    await actor.update({ "system.reactions.defenseValue": defenseValue - 1 });
  } else {
    const universal = Number(actor.system.reactions?.value) || 0;
    await actor.update({ "system.reactions.value": Math.max(0, universal - 1) });
  }
  if (attackId) await markReactedToAttack(actor, attackId);
  // Уклонение/Парирование — тоже «действие», тратящее Прицеливание впустую
  // (wdbc-1rno.5, см. _maybeClearAiming выше).
  await _maybeClearAiming(actor);
  return true;
}

/**
 * {disabled, title} для кнопки, тратящей ОД — образец disabled-armour-
 * periodic-test-btn (templates/actor/parts/tab-combat.hbs): гейт виден ДО
 * клика, а не тостом после клика. Вне активного Encounter
 * canSpendActionPoints сама всегда true — кнопки остаются активны, как и
 * раньше; cost 0 (напр. Натиск, ОД которого списываются позже, на броске
 * атаки) тоже всегда проходит.
 */
export function apSpendGate(actor, cost, { physical, attack = false } = {}) {
  const ok = canSpendActionPoints(actor, cost, { physical, attack });
  if (ok) return { disabled: false, title: "" };
  // Запрет по Состоянию (wdbc-x1nz.2.87/.88) — называем его, а не «не хватает».
  const reason = actionBlockReason(actor, { physical });
  const need = effectiveApCost(actor, cost, { physical });
  return {
    // Мягкая «Строгость правил»: кнопка жива, решает ruleGate при клике; подсказка остаётся.
    disabled: !rulesSoft(),
    title: reason || `Не хватает ОД: нужно ${need}${need !== Number(cost) ? " (имплант сбоит — вдвое)" : ""}, есть ${Number(actor.system.actionPoints?.value) || 0}`
  };
}

/** То же для Реакции (forDefense не гейтится здесь — Уклонение/Парирование сами проверяют свой доп. пул). */
export function reactionSpendGate(actor, { physical } = {}) {
  const ok = canSpendReaction(actor, { physical });
  if (ok) return { disabled: false, title: "" };
  return { disabled: !rulesSoft(), title: actionBlockReason(actor, { physical }) || "Не хватает Реакций" };
}

/** Причина отказа Реакции без Состояния — для строки «вопреки правилу» (повторяет порядок canSpendReaction). */
function reactionDenyText(actor, attackId, forDefense) {
  if (actor.getFlag?.("warhammer-dbc", "running") && !(forDefense && hasDodgeTalent(actor, "speedAwareness"))) return "бежал — Реакций до начала своего Хода нет (стр. 32)";
  if (actor.type === "horde" && !isOwnTurn(actor)) return "Орда тратит Реакции только в свой Ход";
  if (hasReactedToAttack(actor, attackId)) return "на это действие Реакция уже была (стр. 12)";
  return "Реакций не осталось";
}
