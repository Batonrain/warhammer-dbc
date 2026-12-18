// module/rules/cooldown.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Обобщённый троттлинг «раз в X», где X — измеримая единица с ЖИВЫМ текущим
//  значением, сравниваемым с сохранённой меткой последнего использования
//  (wdbc-f4jt: до этого модуля «раз-в-Раунд» умел только apps/game-session.mjs,
//  а «раз в сутки»/«раз в T.b часов» дублировали одну и ту же формулу
//  remaining вручную в apps/sus-an-heal.mjs и combat/armor-mods.mjs).
//
//  ТРИ СЕМЬИ троттлинга — общая плоскость метки, разный способ узнать,
//  что пора сбрасывать:
//
//  1. round / battle — сохранённая метка сравнивается с ЖИВЫМ значением из
//     активного Combat (номер раунда / id самого боя). Сброс происходит
//     САМ, когда живое значение меняется, — отдельного действия ГМа не
//     нужно. Нет активного Combat — отследить нечем, возможность считается
//     доступной (не отнимаем её отсутствием боевого трекера). «battle»
//     сравнивается по game.combat.id: тот же приём, что уже использует
//     combat/evasion-pool.mjs (currentTurnTag) для «этого хода этого боя» —
//     и то же ограничение, что и там: пересоздание Encounter посреди одной
//     стычки даст новый id (открытый вопрос тикета, не решён здесь, т.к. в
//     проекте пока нет отдельного понятия «эта же стычка»).
//
//  2. scene / session — сохранённая метка это булев used, а не живое
//     значение для сравнения: у сцены/сессии нет своего счётчика. Сброс —
//     ЯВНОЕ действие ГМа (кнопки 🎬 Новая сцена / ⏻ Конец сессии в
//     apps/game-session.mjs::resetUsageLimit, массовый скан всех
//     актёров/предметов). Здесь — только чтение/запись ОДНОЙ метки;
//     массовый сброс по кнопке — Foundry-тяжёлая оркестрация, ей место
//     осталась в apps/game-session.mjs, не тут.
//
//  3. worldTime — сохранённая метка это МОМЕНТ (game.time.worldTime), а не
//     текущее состояние: доступность считается по истечении интервала
//     («раз в сутки», «раз в T.b часов»), не по смене живого значения и не
//     по внешнему сбросу.
//
//  Общая плоскость метки для (1) и (2): flags.warhammer-dbc.usageLimits.<key>
//  (точка в имени возможности меняется на дефис — точка в ключе флага
//  Foundry означала бы вложенный путь). resetUsageLimit() в game-session.mjs
//  фильтрует по полю scope, поэтому записи round/battle (scope:
//  "round"/"battle") не попадают под сброс кнопками Сцены/Сессии — так и
//  задумано, у них сброс автоматический, а не по кнопке.
// ═══════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY, SECONDS_PER_MONTH } from "../constants/imperial-calendar.mjs";

const usageKey = flag => String(flag ?? "").replace(/\./g, "-");

/**
 * Текущее живое значение единицы, или undefined — если отследить нечем.
 * "day"/"month" — только для СЧЁТЧИКА (throttleCount ниже, wdbc-sk8s/
 * wdbc-1rno): целый номер игровых суток/условных 30-суточных месяцев от
 * эпохи worldTime=0 (Math.floor(worldTime / SECONDS_PER_{DAY,MONTH})),
 * НЕ то же самое, что worldTime-семья isThrottleReady/markThrottleUsed выше
 * (та считает интервал МЕЖДУ использованиями от сохранённого момента, а не
 * лимит НА календарные сутки/месяцы) — эти пары не путать, они живут в
 * разных плоскостях флага (см. throttleCount/incrementThrottleCount).
 */
function liveValue(unit, doc = null) {
  if (unit === "day")   return Math.floor((Number(game.time?.worldTime) || 0) / SECONDS_PER_DAY);
  if (unit === "month") return Math.floor((Number(game.time?.worldTime) || 0) / SECONDS_PER_MONTH);
  if (!game.combat) return undefined;
  // «Раз в Раунд» (книга, Бой: «от начала Хода персонажа до начала его
  // следующего Хода») — тот же счёт, что «раз в Ход»: ходящий последним не
  // получает второе использование в начале нового Раунда до своего Хода.
  if (unit === "round")  return turnValue(game.combat, doc?.actor ?? doc);
  if (unit === "battle") return game.combat.id;
  if (unit === "turn")   return turnValue(game.combat, doc?.actor ?? doc);
  return undefined;
}

/**
 * «Раз в Ход» (решение Сергея 21.11.2026, Расковать): Ход — свой ход персонажа
 * в Раунде, а не Раунд целиком. Номер Хода актора = номер Раунда, в котором
 * начался его последний Ход: пока очередь в этом Раунде до него не дошла,
 * идёт ещё Ход прошлого Раунда. Так метка сбрасывается в начале СВОЕГО Хода,
 * а не на смене Раунда. Актор не в бою — как «раз в Раунд».
 */
export function turnValue(combat, actor) {
  if (!combat) return undefined;
  const round = Number(combat.round) || 0;
  const turns = combat.turns ?? [];
  const idx = actor ? turns.findIndex(c => c?.actor === actor || (!!actor.uuid && c?.actor?.uuid === actor.uuid)) : -1;
  if (idx < 0) return round;
  return idx > (Number(combat.turn) || 0) ? round - 1 : round;
}

/** Доступна ли Раз-в-<unit> возможность актора ("round" | "battle" |
 *  "nextRound" — заблокирована и в раунд использования, И в следующий:
 *  Медленная Перезарядка узла корабля, wdbc-qhwb; отметка при этом пишется
 *  обычным markCapabilityUsed(…, "round")). */
export function isCapabilityAvailable(actor, flag, unit = "round") {
  if (unit === "nextRound") {
    const cur = liveValue("round");
    if (cur === undefined) return true;
    const stored = actor?.getFlag?.("warhammer-dbc", `usageLimits.${usageKey(flag)}`)?.round;
    return stored === undefined || cur > stored + 1 || cur < stored;
  }
  const current = liveValue(unit, actor);
  if (current === undefined) return true;
  const stored = actor?.getFlag?.("warhammer-dbc", `usageLimits.${usageKey(flag)}`)?.[unit];
  return stored !== current;
}

/** Отметить Раз-в-<unit> возможность актора потраченной в текущем <unit> (или в явно заданном `at`: старт боя звучит до того, как game.combat станет этим боем). */
export async function markCapabilityUsed(actor, flag, unit = "round", at = undefined) {
  if (!actor) return;
  const current = at ?? liveValue(unit, actor);
  if (current === undefined) return;
  await actor.setFlag("warhammer-dbc", `usageLimits.${usageKey(flag)}`, { scope: unit, used: true, [unit]: current });
}

/**
 * То же, что markCapabilityUsed, но патчем для actor.update: метка пишется ОДНИМ
 * обновлением вместе с остальными правками. Отдельный setFlag сразу после другой
 * правки флагов в живом мире затирался (QA 12.12, «Подменить»). {} — вне боя.
 */
export function capabilityUsedPatch(actor, flag, unit = "round") {
  const current = liveValue(unit, actor);
  if (!actor || current === undefined) return {};
  return { [`flags.warhammer-dbc.usageLimits.${usageKey(flag)}`]: { scope: unit, used: true, [unit]: current } };
}

/**
 * Вернуть Раз-в-<unit> возможность: отметка использования снимается (Штиль отменил
 * переброс, ради которого тратилось бесплатное Очко Ключевых Сил). Метку не удаляем, а
 * переписываем — dotted-ключ в unsetFlag Foundry разбирает не как вложенный путь. setFlag
 * СЛИВАЕТ объект с прежним, поэтому поле раунда зануляется явно: иначе used:false остался бы
 * при старом round, и isCapabilityAvailable продолжал бы видеть «уже использовано».
 */
export async function releaseCapabilityUsed(actor, flag, unit = "round") {
  if (!actor) return;
  await actor.setFlag("warhammer-dbc", `usageLimits.${usageKey(flag)}`, { scope: unit, used: false, [unit]: null });
}

/**
 * Израсходована ли возможность актора в текущем scope (сцена/сессия — нет
 * живого значения для сравнения, сброс делает явное действие ГМа, см. п.2
 * в заголовке файла).
 */
export function isRuleUsageUsed(actor, flag) {
  return actor?.getFlag?.("warhammer-dbc", `usageLimits.${usageKey(flag)}`)?.used === true;
}

/** Отметить такую возможность израсходованной до явного сброса ГМа (scope по умолчанию "scene"). */
export async function markRuleUsageUsed(actor, flag, scope = "scene") {
  if (!actor) return;
  await actor.setFlag("warhammer-dbc", `usageLimits.${usageKey(flag)}`, { scope, used: true });
}

/**
 * Секунд до следующей доступности worldTime-троттлинга (0 — доступно прямо
 * сейчас). Чистая функция — usedAt/worldTime/intervalSeconds приходят
 * снаружи, ничего не читает сама (тем же приёмом, что и раньше
 * susAnHealCooldownRemaining/disabledArmourPeriodicTestRemaining по
 * отдельности). intervalSeconds ≤ 0 — вырожденный случай (нет длительности
 * интервала), кнопка доступна всегда, а не виснет заблокированной навечно.
 */
export function worldTimeRemaining(usedAt, worldTime, intervalSeconds) {
  const interval = Number(intervalSeconds) || 0;
  if (interval <= 0 || usedAt == null) return 0;
  const remaining = Number(usedAt) + interval - Number(worldTime);
  return remaining > 0 ? remaining : 0;
}

/** Готов ли worldTime-троттлинг документа (актор/предмет) прямо сейчас. */
export function isWorldTimeCooldownReady(doc, flag, intervalSeconds) {
  const usedAt = doc?.getFlag?.("warhammer-dbc", flag);
  return worldTimeRemaining(usedAt, game.time.worldTime, intervalSeconds) <= 0;
}

/** Завести worldTime-троттлинг документа (актор/предмет) на текущий момент. */
export async function markWorldTimeCooldownUsed(doc, flag) {
  if (!doc) return;
  await doc.setFlag("warhammer-dbc", flag, game.time.worldTime);
}

/**
 * Единицы «Частоты» для гейта ручного запуска kind:"script" в Конструкторе
 * МЕХАНИКА (wdbc-f4jt) — диспетчер поверх трёх семей выше, единая точка
 * входа, чтобы вызывающему (кнопка «▶ Запустить») не пришлось знать, какая
 * из трёх семей стоит за конкретным unit. "day" — тонкая обёртка над
 * worldTime с фиксированным интервалом в сутки (та же величина, что у
 * apps/sus-an-heal.mjs).
 */
export const THROTTLE_UNITS = ["turn", "round", "battle", "scene", "session", "day", "month"];

/** Готова ли троттлящаяся запись документа (актор/предмет) к запуску сейчас. */
export function isThrottleReady(doc, flag, unit) {
  if (unit === "turn" || unit === "round" || unit === "battle") return isCapabilityAvailable(doc, flag, unit);
  if (unit === "scene" || unit === "session") return !isRuleUsageUsed(doc, flag);
  if (unit === "day") return isWorldTimeCooldownReady(doc, flag, SECONDS_PER_DAY);
  if (unit === "month") return isWorldTimeCooldownReady(doc, flag, SECONDS_PER_MONTH);
  return true;
}

/** Отмечает троттлящуюся запись документа использованной прямо сейчас. */
export async function markThrottleUsed(doc, flag, unit) {
  if (unit === "turn" || unit === "round" || unit === "battle") return markCapabilityUsed(doc, flag, unit);
  if (unit === "scene" || unit === "session") return markRuleUsageUsed(doc, flag, unit);
  if (unit === "day" || unit === "month") return markWorldTimeCooldownUsed(doc, flag);
}

/**
 * СЧЁТЧИК «до N раз за <unit>» — часть находок Реестра Возможностей не
 * укладывается в единичный gate выше (wdbc-f4jt): «Bone Song — до F.b раз
 * за сессию», «Песнь Скорости — до 3 раз за сессию», «Skillful Torture — не
 * более W.b раз в сутки» (wdbc-sk8s). round/battle/day используют ТО ЖЕ
 * живое сравнение (liveValue) — для "day" это целый номер игровых суток,
 * НЕ то же самое, что worldTime-семья isThrottleReady/markThrottleUsed
 * выше (та мерит интервал МЕЖДУ использованиями от сохранённого момента,
 * эта — сброс по смене календарных суток, разные плоскости хранения); в
 * рамках ЭТОЙ пары функций конфликта нет, unit единый и однозначный.
 * scene/session — тот же явный сброс кнопкой (game-session.mjs::
 * resetUsageLimit, который умеет обнулять и count, не только used). Пишет в
 * ту же плоскость usageLimits.<key>, но своим полем count — с булевым gate
 * выше эта пара функций для одного flag не смешивается (запись выбирает
 * ОДИН режим при авторинге, не оба сразу).
 */

/** Сколько раз уже потрачено в ТЕКУЩЕМ unit — 0, если раунд/бой/сутки/месяц сменились или счётчика нет. */
export function throttleCount(doc, flag, unit) {
  const entry = doc?.getFlag?.("warhammer-dbc", `usageLimits.${usageKey(flag)}`);
  if (!entry) return 0;
  if (unit === "turn" || unit === "round" || unit === "battle" || unit === "day" || unit === "month") {
    const current = liveValue(unit, doc);
    if (current === undefined) return 0;
    return entry[unit] === current ? (Number(entry.count) || 0) : 0;
  }
  return Number(entry.count) || 0;
}

/** Есть ли ещё запас счётчика (unit ∈ round/battle/day/month/scene/session) до max. */
export function isThrottleCountAvailable(doc, flag, unit, max) {
  return throttleCount(doc, flag, unit) < (Number(max) || 0);
}

/**
 * Списывает одно использование счётчика — тихо не превышает max.
 *
 * @returns {Promise<boolean>} засчитано ли использование. Ответ нужен тем, кто
 * отчитывается игроку: Пожиратель Варпа писал «Насыщение засчитано» и на
 * пятом за месяц, когда счётчик уже стоял на четырёх и списание молча не
 * происходило (wdbc-3bl).
 */
export async function incrementThrottleCount(doc, flag, unit, max) {
  if (!doc) return false;
  const used = throttleCount(doc, flag, unit);
  if (used >= (Number(max) || 0)) return false;
  const patch = { scope: unit, count: used + 1 };
  if (unit === "turn" || unit === "round" || unit === "battle" || unit === "day" || unit === "month") {
    const current = liveValue(unit, doc);
    if (current === undefined) return false;
    patch[unit] = current;
  }
  await doc.setFlag("warhammer-dbc", `usageLimits.${usageKey(flag)}`, patch);
  return true;
}
