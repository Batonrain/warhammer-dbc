// module/rules/command.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЧТО ПОДЧИНЁННЫЙ ПОЛУЧАЕТ ОТ КОМАНДОВАНИЯ — чистые функции, без Foundry.
//
//  Команды нигде не пишутся на подчинённых: их состояние живёт у отдающего, а
//  подчинённые читают карточку в чате. Значит вопрос всегда один — что из
//  отданного вообще доходит до конкретного актора. У Орды ответ особый: она
//  «не получает эффектов Командования, кроме эффектов 1 и 3 Командного
//  Присутствия», а тесты Командования умеют только лечить ей психологический
//  урон.
//
//  Правило одно на два пути: и на состав Отряда, и на свободный список
//  «Под моим Присутствием» у командира-персонажа.
// ════════════════════════════════════════════════════════════════════════════

import { hasRuleFlag } from "./flags.mjs";
import { itemHasName } from "./predicates.mjs";
import { cyberShepherdReach } from "./lacrimallus-talents.mjs";

/**
 * Ключи преимуществ Командного Присутствия в порядке книги.
 * 1 — Экстремальный Урон, 2 — Концентрация огня, 3 — Воля Командира.
 * Порядок значим: правила ссылаются на них номерами.
 */
export const PRESENCE_ORDER = ["extreme", "focus", "morale"];

/** Номер преимущества по книге (1-3) — для подписей «эффект 2». */
export function presenceNumber(key) {
  const idx = PRESENCE_ORDER.indexOf(key);
  return idx < 0 ? 0 : idx + 1;
}

/**
 * Какие преимущества Присутствия доходят до актора этого типа.
 *
 * Орде — только 1-е и 3-е: Концентрация огня строит «Тройки» из отдельных
 * бойцов, а толпа и так бьёт всей массой (её собственные бонусы за Магнитуду
 * заменяют концентрацию).
 */
export function presenceBenefitsFor(actorType) {
  if (actorType === "horde") return ["extreme", "morale"];
  return [...PRESENCE_ORDER];
}

/**
 * Почему до КОНКРЕТНОГО подчинённого не доходит ничего из Командования —
 * ни Команды, ни Присутствие («Раны и Урон», «Статусы», wdbc-x1nz.2.90):
 *  - Без сознания — «не может видеть и слышать других»: не слышит приказа и
 *    не видит жеста, исключений книга не даёт;
 *  - Оглох — «не может получать эффектов Командования, если только его
 *    командир не отдаёт приказы языком жестов, телепатически, или через
 *    Ноосферу». Исключение — возможность communication.deafExempt (grantFlag
 *    на самом подчинённом, как и было, wdbc-r5o7.6).
 *
 * @returns {string} подпись причины («Оглох»/«Без сознания») или "" — доходит
 */
export function commandBlockReason(actor, allActors = globalThis.game?.actors) {
  const c = actor?.system?.conditions;
  if (c?.unconscious) return "Без сознания";
  if (c?.deafened && !hasRuleFlag(actor, "communication.deafExempt")
      && !battleSignsReach(actor, allActors)) return "Оглох";
  return "";
}

/**
 * Боевые Жесты (Talant Лидерства): «отряд персонажа может общаться его языком жестов» — Оглохший
 * член Отряда, чей Лидер/Командир/Координатор знает Жесты, Команды получает (книга: «кроме
 * жестов/телепатии/Ноосферы»). Жесты надо видеть (Аудит 06.12, пачка 4): на сцене — зрение токена
 * (стены, свет, дым; проверку ставит combat/perception-scene.mjs через setBattleSignsSight — правила
 * без Foundry), без сцены или без токена — решает стол.
 * «Только Короткие, раз в Раунд» — за столом.
 * @param {(actor:object, head:object)=>boolean} [sees]  видит ли подчинённый командира
 */
export function battleSignsReach(actor, allActors = globalThis.game?.actors, sees = sceneSight) {
  const uuid = actor?.uuid;
  if (!uuid || !allActors) return false;
  const list = [...allActors];
  const squad = list.find(a => a?.type === "squad" && (a.system?.members ?? []).some(m => m?.uuid === uuid));
  if (!squad) return false;
  const posts = squad.system?.posts ?? {};
  const heads = ["leader", "commander", "coordinator"].map(k => posts[k]?.uuid).filter(u => u && u !== uuid);
  return list.some(a => heads.includes(a?.uuid)
    && [...(a.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Battle Signs"))
    && sees(actor, a));
}

let sceneSight = () => true;
/** Проверка «видит командира» живой сцены (combat/perception-scene.mjs). */
export function setBattleSignsSight(fn) { sceneSight = fn; }

/**
 * Доходят ли до актора Короткие и Детальные Команды.
 *
 * До Орды — нет: «не получает эффектов Командования, кроме эффектов 1 и 3
 * Командного Присутствия». Единственное, на что годится тест Командования по
 * Орде, — вернуть ей психологический урон (см. commandHealsPsych).
 *
 * Оглох (стр. 30-31, wdbc-r5o7.6): «не получает эффектов Командования, кроме
 * жестов/телепатии/Ноосферы» — та же идея («не слышит устные команды»), но
 * per-АКТОР, а не per-тип, поэтому второй параметр опционален (Отряд как
 * список типов эту проверку не касается, только конкретный подчинённый).
 * Исключение — возможность communication.deafExempt (grantFlag, ещё не
 * выдаётся ни одним правилом книги — читатель заведён заранее для будущих
 * Талантов/трейтов на телепатию/жесты, тем же приёмом, что и прочие
 * capability-флаги этого файла).
 */
export function receivesCommands(actorType, actor = null) {
  if (actorType === "horde") return false;
  // Оглох/Без сознания (wdbc-x1nz.2.90) — см. commandBlockReason.
  if (commandBlockReason(actor)) return false;
  return true;
}

/**
 * Доходит ли отданное до бойца, провалившего тест Морали (moraleLost): только
 * Короткая «Укрепление Морали» и из Детальной — лишь «Храбрость» (поэтому
 * Детальная доходит частично, и сводка называет это отдельно).
 * @returns {"full"|"bravery"|""}
 */
export function moraleLostReach(kind, shortKey = "") {
  if (kind === "short" && shortKey === "morale") return "full";
  if (kind === "detail") return "bravery";
  return "";
}

/** Лечит ли успешный тест Командования психологический урон этому актору. */
export function commandHealsPsych(actorType) {
  return actorType === "horde";
}

/**
 * Действуют ли на актора эффекты, смещающие его против воли (Давление, Отскок,
 * командные сдвиги строя). На Орду — нет: сдвинуть толпу нельзя.
 */
export function canBeForcedToMove(actorType) {
  return actorType !== "horde";
}

/**
 * Бонус актора к тесту против Подавления. Подавление на Ордах работает, но они
 * получают бонус, равный Магнитуде: залп по толпе теряется в толпе.
 */
export function suppressionBonus(actor) {
  if (actor?.type !== "horde") return 0;
  return Math.max(0, Number(actor?.system?.magnitude?.value) || 0);
}

/**
 * Полная сводка по одному подчинённому: что до него доходит и что нет.
 * Её показывают и лист Отряда, и панель «Под моим Присутствием».
 *
 * @param {string} actorType
 * @param {string} [benefitKey] выбранное сейчас преимущество Присутствия
 * @param {object} [actor] сам подчинённый — нужен для per-актор
 *   исключений (Оглох, Без сознания — commandBlockReason); без него
 *   учитывается только тип.
 * @param {object} [opts]
 * @param {boolean} [opts.moraleLost] провалил тест Морали («Мораль и Потеря
 *   Командования», wdbc-x1nz.2): «теряет все преимущества Командования, и в
 *   течение следующего Раунда не может получать Команд, кроме Короткой
 *   Команды „Укрепление Морали“ и Детальной Команды „Храбрость“». Метка живёт
 *   на записи Отряда (members[].moraleLost), не на самом акторе.
 * @returns {{presence:string[], presenceApplies:boolean, commands:boolean,
 *            blockedBy:string, moraleLost:boolean, healsPsych:boolean,
 *            forcedMove:boolean, notes:string[]}}
 *   commands:false у moraleLost — «Укрепление Морали»/«Храбрость» до него
 *   всё же доходят, это отдельно проверяет вызывающая сводка.
 */
export function commandReachFor(actorType, benefitKey = "", actor = null, { moraleLost = false } = {}) {
  // Кибер-Пастырь (Лакрималлус): Орда тех-траллов получает Команды «как если бы
  // была одиночным персонажем» — тест Командования по ней Tech-Use(I) (за столом).
  const shepherd = actorType === "horde" && cyberShepherdReach(actor);
  if (shepherd) {
    const r = commandReachFor("character", benefitKey, actor, { moraleLost });
    r.notes.unshift("Кибер-Пастырь: Орда тех-траллов получает Команды как одиночный персонаж (тест — Tech-Use(I)).");
    return r;
  }
  // Оглох/Без сознания (wdbc-x1nz.2.90): не доходит ВСЁ — и Команды, и
  // Присутствие. Раньше Присутствие глухоту не проверяло вовсе.
  const blockedBy = commandBlockReason(actor);
  const lost = !!moraleLost;
  // Оглохший слышит только жестами (Боевые Жесты): «Командиры могут отдавать им только Короткие
  // Команды, и не более одной в Раунд» — ни Присутствия, ни Детальных.
  const signsOnly = !blockedBy && !!actor?.system?.conditions?.deafened
    && !hasRuleFlag(actor, "communication.deafExempt");
  const presence = (blockedBy || lost || signsOnly) ? [] : presenceBenefitsFor(actorType);
  const notes = [];

  if (actorType === "horde") {
    notes.push("Орде доходят только эффекты 1 и 3 Командного Присутствия.");
    notes.push("Короткие и Детальные Команды на Орду не действуют.");
    notes.push("Тест Командования по Орде лечит ей психологический урон.");
    notes.push("Смещающие против воли эффекты на Орду не действуют.");
    notes.push("Подавление работает, но Орда получает бонус, равный Магнитуде.");
    if (benefitKey && !presence.includes(benefitKey))
      notes.push(`Выбранное преимущество (эффект ${presenceNumber(benefitKey)}) до Орды не доходит.`);
  }

  const commands = receivesCommands(actorType, actor) && !lost;
  if (blockedBy === "Оглох")
    notes.push("Оглох: не получает Команды и Присутствие (кроме жестов/телепатии/Ноосферы).");
  if (blockedBy === "Без сознания")
    notes.push("Без сознания: не видит и не слышит — ни Команды, ни Присутствие не доходят.");
  if (signsOnly)
    notes.push("Оглох, командуют Боевыми Жестами: только Короткие Команды, не более одной в Раунд.");
  if (lost && !blockedBy)
    notes.push("Провалил тест Морали: преимущества Командования потеряны; в следующий Раунд доходят только «Укрепление Морали» и «Храбрость».");

  return {
    presence,
    // Без выбранного преимущества «доходит ли Присутствие вообще» — у
    // Оглохшего/Без сознания нет (раньше !benefitKey давал true всем).
    signsOnly,
    presenceApplies: (blockedBy || lost || signsOnly) ? false : (!benefitKey || presence.includes(benefitKey)),
    blockedBy,
    moraleLost: lost,
    commands,
    healsPsych: commandHealsPsych(actorType),
    forcedMove: canBeForcedToMove(actorType),
    notes
  };
}
