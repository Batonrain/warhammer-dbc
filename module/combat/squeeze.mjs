// module/combat/squeeze.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Стены и Двери (wdbc-x1nz.2, стр. 31) — живой детект протискивания сквозь
//  дверь уже половины Базы. Только НАПОМИНАНИЕ (карточка в чат) — штраф ГМ
//  вводит сам, книга нарочно не даёт числа («ключевое слово здесь «может»»).
//
//  Тот же preUpdateToken/updateToken приём, что у combat/free-attack.mjs:
//  «до» запоминаем в preUpdateToken (Map по id токена, протухает по TTL —
//  та же защита от отменённого/незавершённого драга, что там), «после»
//  сверяем в updateToken. Ограничено isBaseTrackedActor (tactical-map.mjs) —
//  только у тех, для кого вообще посчитана База, протискивание что-то значит.
// ═══════════════════════════════════════════════════════════════════════════

import { narrowestDoorCrossed, isSqueeze } from "../rules/squeeze.mjs";
import { actorBaseSizeCells, isBaseTrackedActor } from "./tactical-map.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { tokenDocAfterUpdate } from "../helpers/token-after-update.mjs";

/** Стены-двери сцены (WALL_DOOR_TYPES: 0 none, 1 door, 2 secret — оба варианта считаются). */
function doorWallsOnScene(scene) {
  return (scene?.walls?.contents ?? []).filter(w => Number(w.door) > 0);
}

/**
 * Проверка одного перемещения: пересекло ли оно дверь уже половины Базы.
 * Принимает уже готовые данные — тестируется без canvas.
 * @returns {{doorWidthCells:number}|null}
 */
export function checkSqueeze({ fromCenter, toCenter, doorWalls, cellPx, baseSize }) {
  if (!baseSize) return null; // Базы нет вовсе (см. squeezeBaseSize) — проверять не с чем
  const width = narrowestDoorCrossed(fromCenter, toCenter, doorWalls, cellPx);
  if (width == null) return null;
  return isSqueeze(width, baseSize) ? { doorWidthCells: width } : null;
}

/**
 * База для проверки тесноты, в клетках. По правилу (rules/tactical-map.mjs::
 * baseSizeCells) — 2 или 3; у Размера 2+ правило отдаёт null («на откуп
 * ГМу», стр. 31), и тогда База — больший размер токена: этим ГМ и выражает
 * своё решение о Базе крупного существа на карте (wdbc-bjy1.9, решение
 * владельца). Токен не перевели из 1×1 — теснота молчит, как и раньше.
 */
export function squeezeBaseSize(ruleBase, tokenWidth, tokenHeight) {
  if (ruleBase) return ruleBase;
  return Math.max(Number(tokenWidth) || 0, Number(tokenHeight) || 0) || null;
}

export async function postSqueezeReminder(actor, tokenName) {
  const rollMode = game.settings.get("core", "rollMode");
  const messageData = ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("run", "#ffcf4d")}${esc(tokenName)} — протискивается в проём</div>
        <div class="roll-threshold">Проём уже половины Базы (стр. 31). ГМ <b>может</b> дать штраф на тесты движения/уклонения от атак и штраф от длинного рукопашного оружия на атаку — необязательно, решает ГМ.</div>
      </div>`,
    sound: null
  }, rollMode);
  await ChatMessage.create(messageData);
}

function centerOf(x, y, widthCells, heightCells, gridSize) {
  return { x: x + (widthCells * gridSize) / 2, y: y + (heightCells * gridSize) / 2 };
}

// tokenId → { x, y, ts } — позиция ДО перемещения; запасной путь.
// Основной (возврат QA 594-t7): позиция «до» едет в options ЭТОГО обновления
// (options.whSqueezeFrom, тот же приём, что whFreeAttackPre у Свободной атаки) —
// на медленном сервере между preUpdateToken и updateToken проходило ~9 с, и
// запись по TTL 5 с успевала стереться, карточка не приходила.
const _preMovePos = new Map();
const PRE_MOVE_TTL_MS = 60000;

function pruneStalePreMovePos(now = Date.now()) {
  for (const [id, entry] of _preMovePos) if (now - entry.ts > PRE_MOVE_TTL_MS) _preMovePos.delete(id);
}

function movesPosition(changes) {
  return Object.prototype.hasOwnProperty.call(changes, "x")
      || Object.prototype.hasOwnProperty.call(changes, "y");
}

export function initSqueezeHooks() {
  Hooks.on("preUpdateToken", (tokenDoc, changes, options) => {
    pruneStalePreMovePos();
    if (!movesPosition(changes)) return;
    _preMovePos.set(tokenDoc.id, { x: tokenDoc.x, y: tokenDoc.y, ts: Date.now() });
    // По id токена: групповое перемещение (Scene#moveTokens) идёт одним обновлением
    // с общими options — у каждого токена своя позиция «до» (ревью 30.11).
    if (options) options.whSqueezeFrom = { ...(options.whSqueezeFrom ?? {}), [tokenDoc.id]: { x: tokenDoc.x, y: tokenDoc.y } };
  });

  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    pruneStalePreMovePos();
    const own = options?.whSqueezeFrom?.[tokenDoc.id];
    const before = (own && Number.isFinite(Number(own.x)) && Number.isFinite(Number(own.y)))
      ? { x: Number(own.x), y: Number(own.y) } : _preMovePos.get(tokenDoc.id);
    _preMovePos.delete(tokenDoc.id);
    // Только клиент, вызвавший перемещение, репортит протискивание — тот же
    // приём, что free-attack.mjs (иначе карточка ушла бы с каждого клиента разом).
    if (userId !== game.user.id) return;
    if (!before || !movesPosition(changes)) return;

    const actor = tokenDoc.actor;
    if (!isBaseTrackedActor(actor)) return;
    const baseSize = squeezeBaseSize(actorBaseSizeCells(actor), tokenDoc.width, tokenDoc.height);
    if (!baseSize) return;

    const scene = tokenDoc.parent;
    const gridSize = scene?.grid?.size || 100;
    const fromCenter = centerOf(before.x, before.y, tokenDoc.width, tokenDoc.height, gridSize);
    // Куда пришёл — из changes (анимированное перемещение, Sahara 589-updatetoken).
    const at = tokenDocAfterUpdate(tokenDoc, changes);
    const toCenter   = centerOf(at.x, at.y, tokenDoc.width, tokenDoc.height, gridSize);
    const doorWalls  = doorWallsOnScene(scene);

    const result = checkSqueeze({ fromCenter, toCenter, doorWalls, cellPx: gridSize, baseSize });
    if (result) await postSqueezeReminder(actor, tokenDoc.name);
  });

  Hooks.on("deleteToken", tokenDoc => _preMovePos.delete(tokenDoc.id));
}
