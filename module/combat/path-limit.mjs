// module/combat/path-limit.mjs
// ════════════════════════════════════════════════════════════════════════
//  ЛИМИТ ПУТИ ТОКЕНА ЗА ХОД (wdbc-l2urs) — тонкая обвязка хуков Foundry v14
//  поверх чистого правила rules/movement-path.mjs.
//
//  Что делает:
//   1. preMoveToken — токен в начатом бою, на СВОЁМ Ходу, просит перемещение
//      по воле игрока (перетащил/клавиши): считаем итог = уже пройдено за Ход
//      (movement.history.cost, историю пишет и сбрасывает сам Foundry) + этот
//      отрезок (movement.passed.cost) и сверяем с суммой объявленных Действий
//      Движения (Полудвижение/Полное/Натиск/Бег…, combat/movement-actions.mjs::
//      grantMoveAllowance) с потолком Надёжной Поступи Сквата. Не влезает —
//      возвращаем false с уведомлением «Лимит пути исчерпан»: токен остаётся
//      на месте (решение владельца 24.10.2026: БЛОКИРОВАТЬ, не предупреждать).
//   2. moveToken (после перемещения, только у инициатора) — по тому же пути
//      выставляет категорию Хода для Выстрела Навскидку: прошёл дальше
//      Полудвижения → moveDegreeThisTurn="full" (раньше её ставили только
//      кнопки объявления, а сырое перетаскивание мышью — нет).
//
//  Что НЕ блокируется (чтобы не ломать сцену): ГМ (перебор только отмечается
//  уведомлением); перемещение не по воле игрока — Foundry подписывает такое
//  method="api" (телепорт, сдвиги системы, макросы), "hud", "undo", "paste";
//  сдвиг, помеченный `options.whDBC.forcedMove` (rules/movement-path.mjs::
//  displaceToken — так система двигает токен сама, task-bbe1); не-свой Ход
//  (Реакции: Фанатик, Отскок…); вне боя; Орда/Техника/Отряд; верховые (идут на
//  скорости скакуна, которой лист всадника не знает); актор с флагом
//  movementLimitOff. Настройка мира movementPathLimit (off/soft/strict)
//  выключает или ужесточает.
//
//  Принудительные сдвиги (толчок Роундхауса, перевозка, Пересилить партнёра):
//  система токены сама НЕ двигает — их тянет стол руками (method="dragging"),
//  и сам по себе такой шаг от хода игрока не отличить. Руками ГМ — не едят
//  бюджет (ГМ отфильтрован). Руками игрока — тумблер «Следующий сдвиг —
//  вынужденный» в меню Движения (combat/forced-next-move.mjs): пока он
//  включён, первое же перетаскивание (все его отрезки) onPreMoveToken
//  помечает принудительным (опции апдейта whDBC.forcedMove), запоминает его
//  movementId — отрезки в истории ядра пути следующих шагов не считаются — и
//  тумблер гаснет; гаснет он и на любой смене Хода/Раунда, а при перезагрузке
//  страницы пропадает вовсе. Запасные пути: «Телепорт» (blink) в HUD токена и
//  снятие лимита актору (меню Движения, ГМ). Если система начнёт двигать чужой
//  токен программно — только через displaceToken.
// ════════════════════════════════════════════════════════════════════════

import { hasRuleFlag } from "../rules/flags.mjs";
import { rigNoMoveActive } from "../constants/rig.mjs";
import { pathCrossesBase } from "../rules/base-passage.mjs";
import { SURE_TREAD, sureTreadWalkCeiling } from "../rules/squat-traits.mjs";
import { heavyBodyTurnCap } from "../rules/heavy-body.mjs";
import {
  PATH_LIMIT_SETTING, PATH_LIMIT_DEFAULT, PATH_LIMIT_ACTOR_TYPES, PATH_LIMITED_METHODS,
  MOVE_ALLOWANCE_FLAG, PATH_LIMIT_OFF_FLAG, RAN_METERS_FLAG, isForcedMove, forcedMoveOptions,
  normalizePathLimitMode, evaluatePath, moveDegreeFromPath, fmtMeters, pathLimitMessage, walkedMeters
} from "../rules/movement-path.mjs";
import { IN_FLIGHT_ALTITUDES, markMoveDegreeThisTurn } from "./movement-actions.mjs";
import {
  isNextMoveForced, setNextMoveForced, rememberForcedMovement, forcedMovementIds, clearNextMoveForced
} from "./forced-next-move.mjs";
import { initForcedNextIndicator } from "./forced-next-move-indicator.mjs";

const NS = "warhammer-dbc";

/** Текущий режим лимита из настройки мира (сбой чтения = умолчание, не «выключено»). */
export function pathLimitMode() {
  try { return normalizePathLimitMode(game.settings.get(NS, PATH_LIMIT_SETTING)); }
  catch { return PATH_LIMIT_DEFAULT; }
}

/** Попадает ли актор под лимит: тип с экономикой и меню Движения, не верхом. */
export function isPathLimitedActor(actor) {
  if (!actor || !PATH_LIMIT_ACTOR_TYPES.includes(actor.type)) return false;
  // Всадник движется со скоростью скакуна (system.mount.speed) — лист всадника
  // её не знает, поэтому лимит вслепую только мешал бы.
  return !actor.system?.mount?.uuid;
}

/** Расход пути отрезка: стоимость ядра, а при бесконечной (непроходимо) — дистанция. */
function pathCost(part) {
  const cost = Number(part?.cost);
  if (Number.isFinite(cost)) return cost;
  const distance = Number(part?.distance);
  return Number.isFinite(distance) ? distance : 0;
}

/** Все пройденные отрезки — телепорт (blink/displace): путь не меряется. */
function isTeleportOnly(movement, actions) {
  const waypoints = movement?.passed?.waypoints ?? [];
  return waypoints.length > 0 && waypoints.every(w => !!actions?.[w.action]?.teleport);
}

/**
 * Сколько метров токен прошёл САМ: уже за Ход (`used`) и просимый отрезок
 * (`step`). Сумму `history.cost` ядра брать нельзя — в ней и телепорт, и
 * сдвиги ГМ-а, и подъём по высоте на месте (ядро считает расстояние в 3D), и
 * удвоенная цена climb/crawl/jump; разбор по отрезкам — rules/movement-path.mjs::
 * walkedMeters. Нет отрезков в movement (старая форма) — запасной путь по
 * итоговой стоимости.
 * @param {{skipGM?:boolean, actions?:object, forcedIds?:Set<string>}} o  skipGM — отрезки ГМ-а не едят
 *   бюджет игрока; forcedIds — movementId вынужденных сдвигов (тумблер), их отрезки не считаются
 */
export function measureMovement(movement, { skipGM = false, actions = {}, forcedIds = null } = {}) {
  const passedWps = movement?.passed?.waypoints;
  const perSegment = Array.isArray(passedWps) && passedWps.some(w => w && w.cost !== undefined);
  if (!perSegment) return { used: pathCost(movement?.history), step: pathCost(movement?.passed) };
  const history = [...(movement.history?.recorded?.waypoints ?? []), ...(movement.history?.unrecorded?.waypoints ?? [])];
  const isGMUser = skipGM ? (id => !!globalThis.game?.users?.get?.(id)?.isGM) : null;
  return {
    used: walkedMeters(history, { isGMUser, actions, skipMovementIds: forcedIds }),
    step: walkedMeters(passedWps, { start: history.at(-1) ?? movement.origin ?? null, actions, skipMovementIds: forcedIds })
  };
}

// Токен → ключ Хода, на котором ГМ-у уже сказали о переборе: на пачке NPC
// уведомление на каждое перетаскивание было бы потоком.
const _gmNoticed = new Map();
export function _resetPathLimitNotices() { _gmNoticed.clear(); }
function gmNoticeDue(tokenDoc) {
  const combat = tokenDoc?.combatant?.parent;
  const key = `${combat?.id}:${combat?.round}:${combat?.turn}`;
  if (_gmNoticed.get(tokenDoc.id) === key) return false;
  _gmNoticed.set(tokenDoc.id, key);
  return true;
}

/** Токен в начатом бою: его бой и идёт ли сейчас его Ход. */
function turnState(tokenDoc) {
  const combat = tokenDoc?.combatant?.parent ?? null;
  const started = !!combat?.started;
  return { started, ownTurn: started && combat.combatant?.tokenId === tokenDoc.id };
}

/** Потолок «пешком» для актора: Надёжная Поступь, если он не в полёте. */
function walkCeilingOf(actor) {
  if (!hasRuleFlag(actor, SURE_TREAD)) return Infinity;
  if (IN_FLIGHT_ALTITUDES.includes(actor.system?.movement?.altitude)) return Infinity;
  return sureTreadWalkCeiling(actor.system?.movement);
}

/**
 * Потолок пути за Ход и его подпись: Громыхающий Гигант (книга, стр. 114) —
 * «не более SPD×3 в Ход, как пешком, так и любыми другими способами, кроме
 * телепортации» (телепорт в путь не входит и так), в полёте тоже; иначе —
 * Надёжная Поступь. Берётся меньший.
 */
export function pathCeilingOf(actor) {
  // Доставал/укладывал из «очень неудобного» места разгрузки (core-12-m п.11.3).
  if (rigNoMoveActive(actor)) return { ceiling: 0, label: "Очень неудобная разгрузка: в этот Ход" };
  const walk = walkCeilingOf(actor);
  const giant = heavyBodyTurnCap(actor) ?? Infinity;
  return giant < walk
    ? { ceiling: giant, label: "Громыхающий Гигант: всего" }
    : { ceiling: walk, label: null };
}

/**
 * Вердикт по просимому перемещению токена. null — токен вне лимита вообще
 * (не тот тип актора, верхом, нет актора).
 * @param {TokenDocument} tokenDoc
 * @param {object} movement  TokenPreMovementOperation
 * @param {{mode?:string, gm?:boolean, actions?:object, forced?:boolean}} [env]  forced — сдвиг помечен
 *   принудительным (isForcedMove по 3-му аргументу preMoveToken — опциям апдейта)
 */
export function checkPreMove(tokenDoc, movement, env = {}) {
  const actor = tokenDoc?.actor;
  if (!isPathLimitedActor(actor) || !movement) return null;
  const { ownTurn } = turnState(tokenDoc);
  const allowance = actor.getFlag?.(NS, MOVE_ALLOWANCE_FLAG) ?? null;
  const actions = env.actions ?? globalThis.CONFIG?.Token?.movement?.actions;
  const { used, step } = measureMovement(movement, { skipGM: true, actions, forcedIds: forcedMovementIds(actor.uuid) });
  const ceil = pathCeilingOf(actor);
  const verdict = evaluatePath({
    mode: env.mode ?? pathLimitMode(),
    gm: !!env.gm,
    actorOff: !!actor.getFlag?.(NS, PATH_LIMIT_OFF_FLAG),
    method: movement.method,
    forced: !!env.forced,
    teleport: isTeleportOnly(movement, actions),
    recorded: !!movement.recorded,
    ownTurn,
    used,
    step,
    allowance,
    movement: actor.system?.movement,
    // Лист посчитал Движение сам (есть разбор SPD) — нуль у него значит «не может идти».
    speedKnown: Array.isArray(actor.system?.movement?.spdBreakdown),
    ceiling: ceil.ceiling
  });
  return { ...verdict, ...(ceil.label ? { ceilingLabel: ceil.label } : {}), allowance, actorName: tokenDoc.name || actor.name };
}

/**
 * Тумблер «следующий сдвиг — вынужденный» (forced-next-move.mjs): если он
 * включён у актора токена и это перетаскивание/клавиши, сдвиг помечается
 * принудительным прямо в опциях апдейта (дальше их видят moveToken и
 * updateToken), его movementId запоминается, а тумблер гаснет — когда
 * перетаскивание закончилось (нет отрезков pending; многоотрезковое тянется
 * несколькими вызовами хука). Другие способы (api, hud…) тумблер не тратят.
 * @returns {boolean} этот сдвиг вынужденный по тумблеру
 */
function takeManualForcedMove(tokenDoc, movement, options) {
  const key = tokenDoc?.actor?.uuid;
  if (!isNextMoveForced(key) || !movement || !PATH_LIMITED_METHODS.includes(movement.method)) return false;
  if (options && typeof options === "object") Object.assign(options, forcedMoveOptions(options));
  rememberForcedMovement(key, movement.id);
  if (!(movement.pending?.waypoints?.length > 0)) setNextMoveForced(key, false);
  return true;
}

/**
 * Хук preMoveToken: false — перемещение запрещено (лимит пути исчерпан).
 * @param {TokenDocument} tokenDoc
 * @param {object} movement  TokenPreMovementOperation
 * @param {object} [options] опции апдейта (client/documents/token.mjs: Hooks.call("preMoveToken", doc, move, options))
 */
/**
 * «Проходить через Базы врагов просто так нельзя» (стр. 30, core-12-m п.11.4):
 * путь центра токена заходит внутрь Базы враждебного токена — имя того, через
 * кого; иначе "". Летящие (Низкая/Высокая) — над Базами.
 */
export function enemyBaseOnPath(tokenDoc, movement) {
  const actor = tokenDoc?.actor;
  if (!actor || ["low", "high"].includes(actor.system?.movement?.altitude)) return "";
  const size = globalThis.canvas?.grid?.size || 100;
  const half = { x: (Number(tokenDoc.width) || 1) * size / 2, y: (Number(tokenDoc.height) || 1) * size / 2 };
  const start = movement?.origin ?? { x: tokenDoc.x, y: tokenDoc.y };
  const wps = [...(movement?.passed?.waypoints ?? []), ...(movement?.pending?.waypoints ?? [])];
  if (!wps.length) return "";
  const pts = [start, ...wps].map(p => ({ x: Number(p.x) + half.x, y: Number(p.y) + half.y }));
  const me = Number(tokenDoc.disposition) || 0;
  const rects = [];
  for (const t of globalThis.canvas?.tokens?.placeables ?? []) {
    const d = t.document;
    if (!d || d.id === tokenDoc.id || d.hidden) continue;
    // Невидимый игроку враг (за стеной, в темноте) не блокирует и не называется — иначе засада раскрыта.
    if (t.visible === false) continue;
    if (!(me * (Number(d.disposition) || 0) < 0)) continue;          // враг: дружественный ↔ враждебный
    if (d.actor?.getFlag?.("warhammer-dbc", "deceased")) continue;     // труп Базой не мешает
    if (["low", "high"].includes(d.actor?.system?.movement?.altitude)) continue;   // летун над полем — под ним проходят
    rects.push({ x: d.x, y: d.y, w: (Number(d.width) || 1) * size, h: (Number(d.height) || 1) * size, name: d.name });
  }
  return pathCrossesBase(pts, rects)?.name ?? "";
}

export function onPreMoveToken(tokenDoc, movement, options) {
  const manualForced = takeManualForcedMove(tokenDoc, movement, options);
  const mode = pathLimitMode();
  if (mode === "off") return;
  // Сквозь Базу врага — нельзя (ГМ и вынужденный сдвиг не блокируются).
  if (!game.user?.isGM && !manualForced && !isForcedMove(options) && isPathLimitedActor(tokenDoc?.actor)
      && PATH_LIMITED_METHODS.includes(movement?.method)) {
    const through = enemyBaseOnPath(tokenDoc, movement);
    if (through) {
      ui.notifications.warn(`⚠️ Путь проходит через Базу врага (${through}) — так нельзя (стр. 30). Обойдите или попросите ГМа.`);
      return false;
    }
  }
  const verdict = checkPreMove(tokenDoc, movement, { mode, gm: !!game.user?.isGM, forced: manualForced || isForcedMove(options) });
  if (!verdict?.applies) return;
  if (verdict.gmBypass) {
    // ГМ не блокируется (двигает за игрока, обходит правило намеренно), но
    // перебор не должен проходить молча — иначе ГМ не узнает о нём вовсе.
    if (gmNoticeDue(tokenDoc)) {
      ui.notifications.info(`Лимит пути превышен на ${fmtMeters(verdict.over)} м (${verdict.actorName}) — ГМ, пропущено. Дальше на этом Ходу не напоминаю.`);
    }
    return;
  }
  if (verdict.allowed) return;
  ui.notifications.warn(`⚠️ ${pathLimitMessage(verdict.actorName, verdict, verdict.allowance)}`);
  return false;
}

/**
 * Хук moveToken (после перемещения; у всех клиентов, пишет только инициатор):
 * категория Хода для Выстрела Навскидку по честно пройденному пути.
 */
export async function onMoveToken(tokenDoc, movement, operation, user) {
  if (!user || user.id !== game.user?.id) return;
  if (!PATH_LIMITED_METHODS.includes(movement?.method) || !movement.recorded) return;
  if (isForcedMove(operation)) return; // толкнули/перевезли — своего пути токен не прошёл
  const actor = tokenDoc?.actor;
  if (!isPathLimitedActor(actor)) return;
  if (!turnState(tokenDoc).ownTurn) return;
  // Здесь отрезки ГМ-а не отфильтровываем: ГМ двигает NPC своей рукой, и
  // «подвигался дальше Полудвижения» для Выстрела Навскидку это всё равно.
  const { used, step } = measureMovement(movement, {
    actions: globalThis.CONFIG?.Token?.movement?.actions, forcedIds: forcedMovementIds(actor.uuid)
  });
  const total = used + step;
  if (moveDegreeFromPath(total, actor.system?.movement?.halfMove) === "full") {
    await markMoveDegreeThisTurn(actor, "full");
  }
  // Венец Чувственности (Насильники III): дальше A.b+1 м за Ход — перебросы WS/A до конца следующего Хода.
  const { crownOfSensationOnMove } = await import("./crown-of-sensation.mjs");
  await crownOfSensationOnMove(actor, total);
  // Бегущий: сколько реально пробежал (Скоростная Внимательность, combat/
  // defense.mjs). Ядро стирает историю пути на начале любого Хода, а Реакции
  // на бегущего приходятся на чужие Ходы — поэтому цифра живёт флагом.
  if (actor.getFlag?.(NS, "running")) {
    const ran = Math.round(total * 10) / 10;
    if (ran > (Number(actor.getFlag(NS, RAN_METERS_FLAG)) || 0)) await actor.setFlag(NS, RAN_METERS_FLAG, ran);
  }
}

export function initPathLimitHooks() {
  Hooks.on("preMoveToken", onPreMoveToken);
  Hooks.on("moveToken", onMoveToken);
  // История пути ядра стирается на начале любого Хода — вместе с ней гаснут и
  // забытые тумблеры вынужденного сдвига (обход лимита не должен жить дольше Хода).
  Hooks.on("updateCombat", (_combat, changes) => {
    if (changes && ("turn" in changes || "round" in changes)) clearNextMoveForced();
  });
  initForcedNextIndicator();
}
