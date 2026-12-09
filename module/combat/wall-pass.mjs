// module/combat/wall-pass.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Группа «Стены» в игре (правила — rules/wall-pass.mjs; решение Сергея 01.12).
//
//  1. Проход: способ движения токена «Сквозь стены» (CONFIG.Token.movement,
//     walls: null — стены движения не мешают; путь считается как обычный шаг,
//     бюджет движения тот же). Выбирается в HUD токена только тем, у кого
//     сейчас есть источник (Бестелесность, Ключ от Всех Дверей, Псалом
//     Открытых Врат) — по образцу «Тарана» Поглотителя (combat/devourer.mjs).
//     preMoveToken: способность кончилась — шаг запрещён; путь пересекает
//     стену, что останавливает этот источник (освящённая — Ключ, Золотая
//     Стена — Бестелесного; Псалом — никакая), — запрещён. moveToken: после
//     прохода Ключ оставляет дыру, Псалом — открытую дверь (правит ГМ).
//  2. Пометки стены: две галочки в окне настройки стены (только ГМ).
//  3. Зрение: режим обнаружения «сквозь стены» (стены и угол обзора не мешают)
//     у каждого зрячего токена; дальность — по способностям актора в момент
//     проверки (Взор сквозь Преграды X, Сонар 30, Душевидец 10, Истинное
//     Зрение PR×10). Найденные так цели видны контуром.
// ════════════════════════════════════════════════════════════════════════════

import { WALL_PASS_ACTION, SACRED_WALL_FLAG, WARP_WALL_FLAG, SEE_THROUGH_MODE, wallPassSource, wallPassInfo, seeThroughRange,
  barrierOnPath, wallsCrossed, cutWallPlan } from "../rules/wall-pass.mjs";
import { isItemActive, syncItemEffectsDisabled } from "../apps/effects.mjs";
import { PSY_TIMED_FLAG } from "../rules/psy-duration.mjs";

const NS = "warhammer-dbc";
const actorOf = token => token?.actor ?? token?.document?.actor ?? null;

/** Способ движения «Сквозь стены» (init). */
function registerMovementAction() {
  const actions = globalThis.CONFIG?.Token?.movement?.actions;
  if (!actions || actions[WALL_PASS_ACTION]) return;
  actions[WALL_PASS_ACTION] = {
    label: "Сквозь стены",
    icon: "fa-solid fa-ghost",
    order: 91,
    walls: null,
    terrainAction: "walk",
    canSelect: token => !!wallPassSource(actorOf(token), isItemActive)
  };
}

/**
 * Дальность зрения сквозь стены по актору — с кэшем: проверка видимости идёт на
 * каждом кадре движения, а расчёт чувств собирает правила актора (ревью 01.12).
 * Сброс — на смену предметов и самого актора (initWallPass).
 */
const seeRangeCache = new Map();
function cachedSeeRange(actor) {
  if (!actor) return 0;
  const key = actor.uuid;
  if (!seeRangeCache.has(key)) seeRangeCache.set(key, seeThroughRange(actor, isItemActive));
  return seeRangeCache.get(key);
}

/** Режим обнаружения «сквозь стены» и его место у каждого зрячего токена (init). */
function registerSeeThrough() {
  const Base = foundry.canvas.perception.DetectionModeAll;
  class SeeThroughWalls extends Base {
    testVisibility(visionSource, mode, config) {
      const range = cachedSeeRange(visionSource?.object?.actor);
      if (!range) return false;
      return super.testVisibility(visionSource, { ...mode, range }, config);
    }
  }
  CONFIG.Canvas.detectionModes[SEE_THROUGH_MODE] = new SeeThroughWalls({
    id: SEE_THROUGH_MODE, label: "Зрение сквозь стены", tokenConfig: false, walls: false, angle: false,
    type: foundry.canvas.perception.DetectionMode.DETECTION_TYPES.SIGHT
  });
  const TokenDoc = CONFIG.Token.documentClass;
  CONFIG.Token.documentClass = class WhTokenDocument extends TokenDoc {
    /** Дальность считает сам режим (по актору в момент проверки) — здесь только место. */
    _prepareDetectionModes() {
      super._prepareDetectionModes();
      if (this.sight?.enabled) this.detectionModes[SEE_THROUGH_MODE] ??= { enabled: true, range: Infinity };
    }
  };
}

/** Центры токена по точкам пути и признак «этот отрезок — Сквозь стены». */
function pathSegments(tokenDoc, movement, { passedOnly = false } = {}) {
  const wps = [...(movement?.passed?.waypoints ?? []), ...(passedOnly ? [] : (movement?.pending?.waypoints ?? []))];
  const size = canvas?.grid?.size || 100;
  const half = { x: (Number(tokenDoc.width) || 1) * size / 2, y: (Number(tokenDoc.height) || 1) * size / 2 };
  const center = p => ({ x: Number(p.x) + half.x, y: Number(p.y) + half.y });
  const segs = [];
  let prev = center(movement?.origin ?? tokenDoc);
  for (const w of wps) {
    const next = center(w);
    segs.push({ a: prev, b: next, phase: w?.action === WALL_PASS_ACTION });
    prev = next;
  }
  return segs;
}

const sceneWalls = () => (canvas?.walls?.placeables ?? []).map(w => ({
  id: w.document.id, c: w.document.c, door: Number(w.document.door) || 0, flags: w.document.flags?.[NS] ?? {},
  // Открытая дверь — проход, а не преграда (rules/wall-pass.mjs::barrierOnPath).
  open: (Number(w.document.door) || 0) > 0 && w.document.ds === CONST.WALL_DOOR_STATES.OPEN
}));

/** Шаг способом «Сквозь стены»: есть ли ещё способность, не пересекает ли стену, что её останавливает. */
function onPreMoveToken(tokenDoc, movement) {
  const segs = pathSegments(tokenDoc, movement).filter(s => s.phase);
  if (!segs.length || game.user?.isGM) return;
  const info = wallPassInfo(tokenDoc?.actor, isItemActive);
  if (!info) {
    ui.notifications?.warn("⚠️ Сквозь стены: способность больше не действует — смените способ движения в HUD токена.");
    return false;
  }
  const walls = sceneWalls();
  if (info.blockedBy && segs.some(s => barrierOnPath([s.a, s.b], walls, info.blockedBy))) {
    ui.notifications?.warn(info.blockedBy === WARP_WALL_FLAG
      ? "⚠️ Золотая Стена не пропускает бестелесных — сквозь неё не пройти."
      : `⚠️ Путь пересекает освящённую или психическую преграду — ${info.label} её не развеивает.`);
    return false;
  }
}

/**
 * После шага «Сквозь стены»: Ключ от Всех Дверей оставляет дыру, Псалом Открытых
 * Врат — открытую дверь шириной с токен (стр. 301, 377). Стены правит ГМ:
 * запрос уходит активному ГМу (applyWallCut).
 */
function onMoveToken(tokenDoc, movement, _operation, user) {
  // v14: четвёртый аргумент moveToken — сам User, не id (client/documents/token.mjs).
  if (user?.id !== game.user?.id) return;
  const info = wallPassInfo(tokenDoc?.actor, isItemActive);
  if (!info?.leaves) return;
  // Только пройденное: остановленное на полпути движение не режет стену впереди.
  const segs = pathSegments(tokenDoc, movement, { passedOnly: true }).filter(s => s.phase);
  if (!segs.length) return;
  // Двери не режем; стены, что источник не берёт, он и не прошёл (их отсёк preMoveToken).
  const cuts = [];
  for (const s of segs) {
    for (const { wall, point } of wallsCrossed([s.a, s.b], sceneWalls(), w => !w.door && !(info.blockedBy && w.flags?.[info.blockedBy]))) {
      if (!cuts.some(c => c.wallId === wall.id)) cuts.push({ wallId: wall.id, x: Math.round(point.x), y: Math.round(point.y) });
    }
  }
  if (!cuts.length) return;
  const payload = { sceneId: tokenDoc.parent?.id, actorUuid: tokenDoc.actor?.uuid, mode: info.leaves,
    width: Math.round((Number(tokenDoc.width) || 1) * (canvas?.grid?.size || 100)), cuts };
  if (game.user?.isGM) return applyWallCut(payload, game.user);
  if (!game.users?.activeGM) return ui.notifications?.warn("Стену после прохода правит Мастер — его нет в игре: проём не создан.");
  game.socket?.emit("system.warhammer-dbc", { action: "wallCut", userId: game.user.id, ...payload });
}

/** Псалом Открытых Врат вне боя: после первого прохода сквозь стены срок «до конца Хода» снимается. */
async function endOutOfCombatPsalm(actor) {
  for (const item of actor?.items ?? []) {
    const st = item.flags?.[NS]?.[PSY_TIMED_FLAG];
    if (item.type !== "techPower" || !st?.untilMove) continue;
    await item.unsetFlag(NS, PSY_TIMED_FLAG);
    await syncItemEffectsDisabled(item);
  }
}

/** ГМ: разрезать стены проёмом (дыра) или открытой дверью. Сверяет владельца и источник. */
export async function applyWallCut({ sceneId, actorUuid, mode, width, cuts } = {}, requester = null) {
  if (!game.user?.isGM) return;
  const scene = game.scenes?.get(sceneId);
  const actor = actorUuid ? await fromUuid(actorUuid).catch(() => null) : null;
  if (!scene || !actor || !Array.isArray(cuts) || !["hole", "door"].includes(mode)) return;
  if (requester && !requester.isGM && !actor.testUserPermission?.(requester, "OWNER")) return;
  if (wallPassInfo(actor, isItemActive)?.leaves !== mode) return;
  const w = Math.max(10, Math.min(Number(width) || 0, 10 * (scene.grid?.size || 100)));
  const create = [], remove = [];
  for (const cut of cuts.slice(0, 20)) {
    const wall = scene.walls?.get(cut?.wallId);
    if (!wall || wall.door) continue;
    const plan = cutWallPlan(wall.c, { x: Number(cut.x) || 0, y: Number(cut.y) || 0 }, w);
    const base = wall.toObject();
    delete base._id;
    for (const c of plan.pieces) create.push({ ...foundry.utils.deepClone(base), c });
    if (mode === "door") {
      create.push({ ...foundry.utils.deepClone(base), c: plan.gap,
        door: CONST.WALL_DOOR_TYPES.DOOR, ds: CONST.WALL_DOOR_STATES.OPEN });
    }
    remove.push(wall.id);
  }
  if (!remove.length) return;
  if (create.length) await scene.createEmbeddedDocuments("Wall", create);
  await scene.deleteEmbeddedDocuments("Wall", remove);
  // Псалом вне боя (rules/psy-duration.mjs, untilMove): Ход вне боя — это перемещение;
  // прошёл сквозь стену — срок гаснет. Здесь, у ГМа, после разреза: иначе снятие срока
  // могло бы обогнать запрос на разрез, и сверка источника выше его отвергла бы.
  if (mode === "door") await endOutOfCombatPsalm(actor);
}

/** Пометки стены в её окне (ГМ): освящённая преграда и Золотая Стена. */
function onRenderWallConfig(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const doc = app?.document;
  if (!root || !doc || root.querySelector(`[name="flags.${NS}.${SACRED_WALL_FLAG}"]`)) return;
  // Первый блок окна — «Ограничения» (движение, зрение, свет, звук): галочки рядом с ними.
  const fieldset = root.querySelector("fieldset");
  if (!fieldset) return;
  const row = (flag, label, hint) => {
    const group = document.createElement("div");
    group.className = "form-group";
    group.innerHTML = `<label>${label}</label>
      <div class="form-fields"><input type="checkbox" name="flags.${NS}.${flag}" ${doc.getFlag?.(NS, flag) ? "checked" : ""}></div>
      <p class="hint">${hint}</p>`;
    fieldset.append(group);
  };
  row(SACRED_WALL_FLAG, "Освящённая / психическая преграда", "Не пропускает «Сквозь стены» Ключа от Всех Дверей (стр. 301).");
  row(WARP_WALL_FLAG, "Золотая Стена", "Не пропускает «Сквозь стены» Бестелесных (рунная вязь, стр. 433).");
}

/** Всё сразу — из init (warhammer-dbc.mjs). */
export function initWallPass() {
  registerMovementAction();
  registerSeeThrough();
  Hooks.on("preMoveToken", onPreMoveToken);
  Hooks.on("moveToken", onMoveToken);
  Hooks.on("renderWallConfig", onRenderWallConfig);
  // Включил Истинное Зрение / получил Сонар — цели за стеной видны сразу, без сдвига токена.
  const refresh = item => {
    const actor = item?.parent;
    if (actor?.documentName !== "Actor") return;
    seeRangeCache.delete(actor.uuid);
    if (canvas?.ready && actor.getActiveTokens?.().length) canvas.perception?.update?.({ refreshVision: true });
  };
  for (const h of ["createItem", "updateItem", "deleteItem"]) Hooks.on(h, refresh);
  Hooks.on("updateActor", actor => seeRangeCache.delete(actor?.uuid));
  Hooks.on("canvasReady", () => seeRangeCache.clear());
}
