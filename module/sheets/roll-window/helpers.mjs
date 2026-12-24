// module/sheets/roll-window/helpers.mjs
// Ассистенты окна броска (стр. 25): кто рядом, список в меню, перетаскивание на чек.
// Кто вправе помогать и что это даёт, решает rules/assists.mjs.

import { assistRejection, assistsBeyondCap, canAssist } from "../../rules/assists.mjs";
import { helperItems } from "./markup.mjs";

/** Персонажи игроков и дружественные токены сцены: из них меню предлагает помощников. */
function nearby(actor) {
  const party = [...(game.users ?? [])].filter(u => !u.isGM && u.character).map(u => u.character);
  const friends = (canvas?.tokens?.placeables ?? [])
    .filter(t => t.visible && t.document.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY).map(t => t.actor);
  return [...new Map([...party, ...friends].filter(a => a && a.id !== actor.id).map(a => [a.uuid, a])).values()];
}

async function droppedActor(ev) {
  let data = null;
  try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { /* не наш дроп */ }
  if (data?.type !== "Actor" && data?.type !== "Token") return null;
  const uuid = data.uuid || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
    || (data.type === "Token" && data.sceneId && data.tokenId ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
  const doc = uuid ? await fromUuid(uuid).catch(() => null) : null;
  return doc?.actor ?? doc;
}

/**
 * Помощники одной стороны теста.
 * @param {object} p
 * @param {object} p.actor кто бросает
 * @param {object[]} p.pool выбранные: { uuid, name, beyondCap }, список общий с расчётом
 * @param {HTMLElement} p.box раздел меню
 * @param {HTMLElement} p.zone куда можно перетащить актора
 * @param {string} [p.prefix] приставка ключей второго теста
 * @param {() => object} p.ctx контекст теста: какой Навык нужен помощнику
 * @param {() => void} p.changed пересчитать окно
 * @returns {() => void} перерисовать раздел меню
 */
export function activateHelpers({ actor, pool, box, zone, prefix = "", ctx, changed }) {
  const around = nearby(actor);
  const why = candidate => assistRejection(candidate, { actor, assistants: pool, ctx: ctx() });
  const add = candidate => {
    const problem = why(candidate);
    if (problem) return ui.notifications.warn(problem);
    pool.push({ uuid: candidate.uuid, name: candidate.name, beyondCap: assistsBeyondCap(candidate) });
    changed();
  };

  box.addEventListener("change", ev => {
    const uuid = ev.target.dataset.uuid, at = pool.findIndex(a => a.uuid === uuid);
    if (at >= 0) { pool.splice(at, 1); changed(); } else add(around.find(a => a.uuid === uuid));
  });
  zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("is-over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("is-over"));
  zone.addEventListener("drop", async ev => {
    ev.preventDefault();
    zone.classList.remove("is-over");
    const candidate = await droppedActor(ev);
    if (candidate) add(candidate);
  });

  let shown = "";
  return () => {
    const free = around.filter(a => !pool.some(p => p.uuid === a.uuid) && canAssist(a, ctx()));
    const html = helperItems([...pool.map(p => ({ ...p, picked: true })), ...free.map(a => ({ uuid: a.uuid, name: a.name, why: why(a) }))], prefix);
    if (html === shown) return;
    shown = html;
    // Перерисовка не должна уводить клавиатуру из открытого меню.
    const focused = box.contains(box.ownerDocument.activeElement) ? box.ownerDocument.activeElement.dataset.mod : null;
    box.innerHTML = html;
    if (focused) (box.querySelector(`[data-mod="${CSS.escape(focused)}"]`) ?? box.querySelector("input"))?.focus({ preventScroll: true });
  };
}
