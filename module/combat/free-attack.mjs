// module/combat/free-attack.mjs
// ════════════════════════════════════════════════════════════════════════
//  СВОБОДНАЯ АТАКА (wdbc-2xku) — обвязка поверх измерения контакта
//  (tactical-map.mjs): preUpdateToken запоминает, с какими вражескими
//  токенами двигающийся был в Базовом/Глубоком контакте ДО перемещения,
//  updateToken сверяет ПОСЛЕ и предлагает каждому, с кем контакт разорван,
//  потратить Реакцию на рукопашный приём +0 — раз в Раунд на реагирующего
//  (isRoundCapabilityAvailable, тот же приём, что у Полной Атаки/Контратаки,
//  module/apps/game-session.mjs), независимо от того, сколько у него Реакций.
//
//  «Выход из Боя» (movement-actions.mjs, declareDisengage) ставит разовый
//  флаг flags.warhammer-dbc.disengageActive — первое же обнаруженное
//  перемещение этого токена гасит Свободные Атаки по нему и само снимает
//  флаг (действие разовое, «на одно движение»).
//
//  Глубокий Контакт (wdbc-x1nz.2.19, стр. 31): переноска раненого/пленного
//  «не вызывает никаких игромеханических эффектов, обычно связанных с
//  движениями, вроде Свободных Атак». Сама переноска (совместное движение
//  двух токенов) не автоматизирована — но пока на акторе стоит флаг
//  flags.warhammer-dbc.deepContactCarry (movement-actions.mjs::
//  toggleDeepContactCarry, пункт меню Движения), ЛЮБОЕ его движение гасит
//  Свободные Атаки, как disengageActive, но НЕ снимается само — переноска
//  обычно длится несколько перемещений подряд, снимается тем же тумблером.
//
//  Сама атака не автоматизирована целиком (нет единого «оружия реакции») —
//  клик по кнопке в чате только списывает Реакцию, отмечает Раунд и
//  назначает цель кликнувшему; сам рукопашный приём +0 наносится как обычно,
//  щелчком по оружию на листе реагирующего (module/sheets/tabs/combat.mjs).
//
//  Ограничено типами, у которых вообще посчитана База/контакт (isBaseTrackedActor
//  из tactical-map.mjs — личный масштаб ИЛИ Шагоход, wdbc-x1nz.2.21, стр. 31);
//  Орда/прочая Техника/Отряд живут другими правилами контакта и в эту
//  механику не входят.
// ════════════════════════════════════════════════════════════════════════

import { tokenRect } from "./horde-tokens.mjs";
import { contactType } from "../rules/tactical-map.mjs";
import { isBaseTrackedActor } from "./tactical-map.mjs";
import { tokenRelationship } from "../regions/auras.mjs";
import { canSpendReaction, spendReaction, hasActionEconomy } from "./action-economy.mjs";
import { tempormortisSlowing } from "./tempormortis.mjs";
import { isRoundCapabilityAvailable, markRoundCapabilityUsed } from "../apps/game-session.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { clearPinnedOnMeleeEntry } from "./suppression.mjs";
import { isForcedMove } from "../rules/movement-path.mjs";
import { isThrottleCountAvailable, incrementThrottleCount } from "../rules/cooldown.mjs";
import { itemHasName } from "../rules/predicates.mjs";

/** Флаг «раз в Раунд» (module/apps/game-session.mjs). */
export const FREE_ATTACK_CAPABILITY = "freeAttack";
/** Счётчик Свободных атак за Раунд у носителя Привратника (rules/cooldown.mjs, поле count). */
export const FREE_ATTACK_COUNTER = "freeAttackGatekeeper";

/**
 * Сколько Свободных атак в Раунд доступно актору. Gatekeeper / Привратник
 * (Рукопашные, стр. 62): «до WS.b свободных атак в Раунд вместо одной».
 * Каждая по-прежнему стоит Реакцию — лимит Реакций проверяется отдельно.
 */
export function freeAttacksPerRound(actor) {
  const gatekeeper = [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Gatekeeper"));
  if (!gatekeeper) return 1;
  const ch = actor?.system?.characteristics?.ws;
  const wsb = Number(ch?.bonus ?? Math.floor((Number(ch?.total) || 0) / 10)) || 0;
  return Math.max(1, wsb);
}

/** Осталась ли у актора Свободная атака в этом Раунде. */
export function freeAttackAvailable(actor) {
  const max = freeAttacksPerRound(actor);
  return max > 1
    ? isThrottleCountAvailable(actor, FREE_ATTACK_COUNTER, "round", max)
    : isRoundCapabilityAvailable(actor, FREE_ATTACK_CAPABILITY);
}

async function markFreeAttackUsed(actor) {
  const max = freeAttacksPerRound(actor);
  if (max > 1) return incrementThrottleCount(actor, FREE_ATTACK_COUNTER, "round", max);
  return markRoundCapabilityUsed(actor, FREE_ATTACK_CAPABILITY);
}

function actorOf(tokenDoc) {
  return tokenDoc?.actor ?? null;
}

function isPersonalScale(tokenDoc) {
  return isBaseTrackedActor(actorOf(tokenDoc));
}

// tokenDocAfterUpdate переехал в helpers/token-after-update.mjs (им пользуются
// и другие хуки updateToken, Sahara 589-updatetoken); реэкспорт — для старых импортов.
export { tokenDocAfterUpdate } from "../helpers/token-after-update.mjs";
import { tokenDocAfterUpdate } from "../helpers/token-after-update.mjs";

/**
 * Враждебные токены сцены личного масштаба в Базовом/Глубоком контакте с данным документом.
 * @param {TokenDocument} tokenDoc
 * @param {object} [at]  где считать токен (tokenDocAfterUpdate) — по умолчанию сам документ
 */
export function enemyContactTokenDocs(tokenDoc, at = null) {
  const rect = tokenRect(at ?? tokenDoc);
  if (!rect) return [];
  const out = [];
  for (const other of canvas?.tokens?.placeables ?? []) {
    const otherDoc = other.document;
    if (otherDoc.id === tokenDoc.id) continue;
    if (!isPersonalScale(otherDoc)) continue;
    if (tokenRelationship(tokenDoc.disposition, otherDoc.disposition) !== "enemy") continue;
    const rectB = tokenRect(otherDoc);
    if (!rectB) continue;
    if (contactType(rect, rectB) !== "none") out.push(otherDoc);
  }
  return out;
}

/** Экипировано ли у актора рукопашное оружие или Пистолет (стр. 30 — «Связан в Рукопашной»). */
function hasLockingWeapon(actor) {
  return (actor?.items ?? []).some(i =>
    i.type === "weapon" && i.system?.equipped
    && (i.system.weaponClass === "melee" || i.system.weaponClass === "pistol"));
}

/**
 * Связан в Рукопашной (стр. 30, wdbc-x1nz.2.64): враги личного масштаба в
 * Базовом/Глубоком контакте с данным документом, вооружённые рукопашным
 * оружием или Пистолетом — подмножество enemyContactTokenDocs выше.
 */
export function lockingContactTokenDocs(tokenDoc) {
  return enemyContactTokenDocs(tokenDoc).filter(doc => hasLockingWeapon(actorOf(doc)));
}

// CONST.TOKEN_DISPOSITIONS.FRIENDLY/NEUTRAL — тот же приём, что у
// regions/auras.mjs (числа продублированы буквально, не тащим
// рантайм-зависимость в чистую логику).
const DISPOSITION_NEUTRAL = 0, DISPOSITION_FRIENDLY = 1;

/** И tokenDoc, и otherDoc — Friendly или Neutral (ни один не Hostile/Secret). */
function bothInNonHostileCamp(dispA, dispB) {
  const inCamp = d => d === DISPOSITION_FRIENDLY || d === DISPOSITION_NEUTRAL;
  return inCamp(dispA) && inCamp(dispB);
}

/**
 * Дружественные (союзные) токены личного масштаба в Базовом/Глубоком
 * контакте с данным документом — Прикрывающая Стойка (стр. 15,
 * wdbc-x1nz.2.66.7): «−20 атакам по союзникам рядом» и триггер свободной
 * атаки читают ровно это подмножество allContactTokenDocs.
 *
 * Решение стола (не книга — книга говорит только «союзники»): помимо точной
 * «ally» (tokenRelationship, оба Hostile ИЛИ оба Friendly) сюда попадает
 * любая пара Friendly/Neutral — прикрывающий-Friendly защищает нейтрального
 * компаньона рядом, и наоборот, нейтральный защищает Friendly. Нельзя просто
 * проверить disposition каждого кандидата отдельно: если оставить только
 * «otherDoc Friendly/Neutral», враждебный NPC в этой Стойке прикрывал бы
 * игровых персонажей просто по факту их Friendly-диспозиции — того самого
 * Friendly, который для него как раз ВРАГ. Поэтому обе диспозиции (данного
 * документа И кандидата) должны лежать по одну сторону: либо обе в
 * Friendly/Neutral, либо обе Hostile (второе — старое поведение, симметрия
 * для враждебных NPC, прикрывающих друг друга).
 */
export function friendlyContactTokenDocs(tokenDoc) {
  const rect = tokenRect(tokenDoc);
  if (!rect) return [];
  const dispA = Number(tokenDoc.disposition) || 0;
  const out = [];
  for (const other of canvas?.tokens?.placeables ?? []) {
    const otherDoc = other.document;
    if (otherDoc.id === tokenDoc.id) continue;
    if (!isPersonalScale(otherDoc)) continue;
    const dispB = Number(otherDoc.disposition) || 0;
    const covered = bothInNonHostileCamp(dispA, dispB)
      || tokenRelationship(dispA, dispB) === "ally";
    if (!covered) continue;
    const rectB = tokenRect(otherDoc);
    if (!rectB) continue;
    if (contactType(rect, rectB) !== "none") out.push(otherDoc);
  }
  return out;
}

/**
 * Союзники данного документа В Прикрывающей Стойке (стр. 15, wdbc-x1nz.2.66.7),
 * в Базовом/Глубоком контакте с ним — подмножество friendlyContactTokenDocs,
 * читает и −20 штраф атакующему, и триггер свободной атаки Прикрывающего.
 */
export function coveringDefendersOf(tokenDoc) {
  return friendlyContactTokenDocs(tokenDoc).filter(d => d.actor?.system?.meleeStance === "covering");
}

/**
 * ВСЕ токены личного масштаба в Базовом/Глубоком контакте с данным документом,
 * независимо от отношения (враг ИЛИ союзник) — для рикошета промаха по цели,
 * Связанной в Рукопашной (стр. 30, wdbc-x1nz.2.64): «случайный персонаж в
 * контакте с целью — это может быть как враг, так и союзник».
 */
export function allContactTokenDocs(tokenDoc) {
  const rect = tokenRect(tokenDoc);
  if (!rect) return [];
  const out = [];
  for (const other of canvas?.tokens?.placeables ?? []) {
    const otherDoc = other.document;
    if (otherDoc.id === tokenDoc.id) continue;
    if (!isPersonalScale(otherDoc)) continue;
    const rectB = tokenRect(otherDoc);
    if (!rectB) continue;
    if (contactType(rect, rectB) !== "none") out.push(otherDoc);
  }
  return out;
}

function movesPosition(changes) {
  return Object.prototype.hasOwnProperty.call(changes, "x")
      || Object.prototype.hasOwnProperty.call(changes, "y");
}

// tokenId → { ids: Set(enemyTokenId), ts }, контакт ДО перемещения (между
// pre/update одного и того же вызова).
//
// wdbc-8zi: запись чистится штатно в updateToken ниже, но апдейт токена
// может быть отменён (другой модуль вернул false из своего preUpdateToken,
// либо запрос вовсе не дошёл до сервера) — тогда updateToken для этого
// tokenId не придёт НИКОГДА, а сам токен обычно продолжает существовать
// (id не освобождается), и запись висела бы в Map бессрочно. Foundry не
// даёт отдельного хука «апдейт отменён», поэтому отмена не детектируется
// напрямую — вместо этого запись помечается временем и протухает сама:
// каждый следующий preUpdateToken/updateToken (не обязательно того же
// токена) чистит все записи старше PRE_MOVE_TTL_MS. deleteToken ниже —
// точный случай (токен удалён, апдейта для него уже не будет в принципе).
const _preMoveContacts = new Map();
const PRE_MOVE_TTL_MS = 5000;

function pruneStalePreMoveContacts(now = Date.now()) {
  for (const [id, entry] of _preMoveContacts) {
    if (now - entry.ts > PRE_MOVE_TTL_MS) _preMoveContacts.delete(id);
  }
}

/**
 * @param {TokenDocument} reactorTokenDoc  кто получает предложение
 * @param {TokenDocument} moverTokenDoc    кого атакует (кнопка целит именно его)
 * @param {string} [reasonHtml]  подпись причины — по умолчанию «покидает
 *   рукопашную с» (движение); Прикрывающая Стойка (wdbc-x1nz.2.66.7) даёт
 *   свою: «атакует союзника персонажа рядом».
 */
export async function offerFreeAttack(reactorTokenDoc, moverTokenDoc, reasonHtml = null) {
  const reactor = actorOf(reactorTokenDoc);
  if (!reactor || !hasActionEconomy(reactor)) return;
  if (!freeAttackAvailable(reactor)) return;
  if (!canSpendReaction(reactor)) return;
  // Темпормортис (core стр. 256): замедленный «не может совершать свободные атаки».
  if (tempormortisSlowing(reactor)) return;
  const perRound = freeAttacksPerRound(reactor);

  const reason = reasonHtml ?? `${esc(moverTokenDoc.name)} покидает рукопашную с ${esc(reactor.name)}`;

  // Это НЕ карточка теста (wdbc-kuun): ни броска, ни Порога, ни исхода —
  // предложение возможности («хочешь потратить Реакцию?»), как «запрос теста»
  // или «зона размещена». Общий сборщик helpers/test-card.mjs собирает
  // результат теста, здесь ему нечего собирать — оставлено как есть.
  const rollMode = game.settings.get("core", "rollMode");
  const messageData = ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: reactor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("sword", "#ff9d4d")}Свободная атака — ${reason}</div>
        <div class="roll-threshold">${perRound > 1 ? `До ${perRound} раз в Раунд (Привратник)` : "Раз в Раунд"}, ценой Реакции: рукопашный приём +0 по нему.</div>
        <div class="roll-defense-btns">
          <button class="wh-free-attack-btn" type="button"
            data-reactor-uuid="${reactor.uuid}" data-mover-uuid="${moverTokenDoc.uuid}">
            Свободная атака (−1 Реакция)
          </button>
        </div>
      </div>`,
    sound: null
  }, rollMode);
  await ChatMessage.create(messageData);
}

/**
 * Разбирает уже случившееся перемещение токена: гасит один разовый флаг
 * «Выход из Боя» либо предлагает Свободную Атаку каждому врагу личного
 * масштаба, чей контакт с этим токеном пропал. Отдельная функция от
 * initFreeAttackHooks — чтобы логику можно было проверить тестом напрямую,
 * не поднимая настоящие Foundry-хуки (см. test/combat/free-attack.test.mjs).
 * @param {TokenDocument} tokenDoc
 * @param {Set<string>} beforeContactIds  id вражеских токенов в контакте ДО перемещения
 * @param {{forced?:boolean, at?:object}} [o]  forced — принудительный сдвиг (толчок, перевозка; options.whDBC.forcedMove,
 *   rules/movement-path.mjs): токен не уходил по своей воле — Свободную Атаку не провоцирует, а разовый флаг
 *   «Выход из Боя» не тратится; Подавление при новом контакте снимается как обычно (Sahara task-bbe1)
 * @param {object} [o.at]  где токен оказался (tokenDocAfterUpdate по changes апдейта): при
 *   анимированном перемещении документ в updateToken ещё стоит на старом месте
 * @returns {Promise<TokenDocument[]>} враги, чей контакт с tokenDoc пропал
 */
export async function processTokenMove(tokenDoc, beforeContactIds, { forced = false, at = null } = {}) {
  const moverActor = actorOf(tokenDoc);
  if (!forced) {
    if (moverActor?.getFlag("warhammer-dbc", "disengageActive")) {
      await moverActor.unsetFlag("warhammer-dbc", "disengageActive");
      return [];
    }
    if (moverActor?.getFlag("warhammer-dbc", "deepContactCarry")) return [];
  }

  const afterDocs = enemyContactTokenDocs(tokenDoc, at);
  const after = new Set(afterDocs.map(d => d.id));
  const broken = [];
  for (const enemyId of beforeContactIds) {
    if (after.has(enemyId)) continue; // контакт с этим врагом остался
    const enemyTokenDoc = (canvas?.tokens?.placeables ?? []).find(t => t.document.id === enemyId)?.document;
    if (!enemyTokenDoc) continue;
    if (forced) continue; // сдвинули не по воле токена — Свободной Атаки нет
    broken.push(enemyTokenDoc);
    await offerFreeAttack(enemyTokenDoc, tokenDoc);
  }

  // Новый контакт снимает Подавление (стр. 33, wdbc-x1nz.2.62) — у ОБЕИХ
  // сторон: и у того, кто подошёл, и у того, к кому подошли (тот тоже
  // «оказался в рукопашной», хотя сам не двигался).
  const gained = afterDocs.filter(d => !beforeContactIds.has(d.id));
  if (gained.length) {
    await clearPinnedOnMeleeEntry(moverActor);
    for (const enemyDoc of gained) await clearPinnedOnMeleeEntry(actorOf(enemyDoc));
  }
  return broken;
}

export function initFreeAttackHooks() {
  Hooks.on("preUpdateToken", (tokenDoc, changes, options) => {
    pruneStalePreMoveContacts();
    if (!game.combat?.started || !movesPosition(changes) || !isPersonalScale(tokenDoc)) return;
    const ids = enemyContactTokenDocs(tokenDoc).map(d => d.id);
    _preMoveContacts.set(tokenDoc.id, { ids: new Set(ids), ts: Date.now(), forced: isForcedMove(options) });
    // Возврат QA 29.11: «Свободная атака приходит не каждый раз». Запись по id
    // токена гонялась: второе перемещение того же токена (путевые точки,
    // быстрый повторный сдвиг) перезаписывало запись до прихода updateToken
    // первого, а тот её удалял — второе перемещение оставалось без «контакта до».
    // Контакт ДО едет в options ЭТОГО обновления; запись по id — запасной путь.
    // По id токена: групповое перемещение — одно обновление с общими options (ревью 30.11).
    if (options) options.whFreeAttackPre = { ...(options.whFreeAttackPre ?? {}), [tokenDoc.id]: { ids, forced: isForcedMove(options) } };
  });

  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    pruneStalePreMoveContacts();
    const own = options?.whFreeAttackPre?.[tokenDoc.id];
    const pre = own ? { ids: new Set(own.ids ?? []), forced: !!own.forced } : _preMoveContacts.get(tokenDoc.id);
    const before = pre?.ids;
    // Запись по id больше не нужна: у следующего обновления свой «контакт до» в options.
    _preMoveContacts.delete(tokenDoc.id);
    // Только клиент, вызвавший перемещение, считает разрыв контакта — иначе
    // карточка в чат ушла бы с каждого подключённого клиента разом.
    if (userId !== game.user.id) return;
    // Поглотитель: «Таран» Напролома — на один свой сдвиг.
    if (movesPosition(changes) && !(pre?.forced || isForcedMove(options))) {
      const { endDevourerRam } = await import("./devourer.mjs");
      await endDevourerRam(tokenDoc);
    }
    if (!before || before.size === 0) return;
    if (!game.combat?.started || !movesPosition(changes)) return;
    await processTokenMove(tokenDoc, before, {
      forced: !!pre?.forced || isForcedMove(options), at: tokenDocAfterUpdate(tokenDoc, changes)
    });
  });

  // Токен удалён до того, как пришёл updateToken (отменённый/незавершённый
  // драг, удаление ГМ-ом прямо во время хода) — апдейта для этого id уже не
  // будет никогда, ждать TTL незачем.
  Hooks.on("deleteToken", tokenDoc => {
    _preMoveContacts.delete(tokenDoc.id);
  });
}

/**
 * Клик по кнопке в чате — списывает Реакцию реагирующего, отмечает Раунд и
 * назначает уходящего целью кликнувшего (дальше — обычный клик по оружию на
 * листе реагирующего, как у любой другой рукопашной атаки).
 */
export async function resolveFreeAttackClick(reactorUuid, moverUuid) {
  const reactor = await fromUuid(reactorUuid).catch(() => null);
  if (!reactor) return ui.notifications.warn("⚠️ Актор реагирующего не найден.");
  if (!reactor.isOwner) return ui.notifications.warn("⚠️ Нет прав на этого актора.");
  if (!freeAttackAvailable(reactor)) {
    return ui.notifications.warn(`⚠️ ${reactor.name}: Свободная атака уже потрачена в этом Раунде.`);
  }
  if (tempormortisSlowing(reactor)) {
    return ui.notifications.warn(`⚠️ ${reactor.name}: время замедлено Темпормортисом — Свободных Атак нет.`);
  }
  if (!await spendReaction(reactor)) {
    return ui.notifications.warn(`⚠️ ${reactor.name}: не хватает Реакции.`);
  }
  await markFreeAttackUsed(reactor);

  const moverTokenDoc = await fromUuid(moverUuid).catch(() => null);
  const moverToken = moverTokenDoc?.object;
  // Foundry v14 убрала User#updateTokenTargets — на ней клик по кнопке падал
  // TypeError'ом ПОСЛЕ списания Реакции: реагирующий платил, а цель не
  // назначалась и уведомление «нанесите приём» не появлялось вовсе (найдено
  // живой проверкой). Таргет ставится тем же способом, что и везде в системе
  // (combat/aim.mjs, module/hooks.mjs): Token#setTarget с releaseOthers.
  if (moverToken && canvas?.ready) {
    moverToken.setTarget(true, { user: game.user, releaseOthers: true });
  }
  ui.notifications.info(`${reactor.name}: Реакция потрачена — нанесите рукопашный приём +0 по ${moverTokenDoc?.name ?? "цели"} со своего листа.`);
}
