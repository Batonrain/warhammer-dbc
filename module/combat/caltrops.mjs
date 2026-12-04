// module/combat/caltrops.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чеснок (core стр. 261) — кнопка предмета: рассыпать сверток. Правила —
//  rules/caltrops.mjs; зона — regions/difficult-terrain.mjs::createCaltropsZone;
//  тест и хромота — combat/movement-terrain.mjs.
//  Полудействие; квадрат 2×2 м ставится мышью, ближний край — не дальше S.b м
//  от Базы бросающего; сверток расходуется (−1 шт.).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { pxPerMeter, placeAttackTemplate } from "./templates.mjs";
import { createCaltropsZone } from "../regions/difficult-terrain.mjs";
import { caltropsTooFar, CALTROPS_SIZE_M } from "../rules/caltrops.mjs";

/** Метры от края Базы токена до ближнего края прямоугольника. */
function edgeToRectMeters(token, rect, px) {
  const c = token.center;
  const nx = Math.max(rect.x, Math.min(c.x, rect.x + rect.width));
  const ny = Math.max(rect.y, Math.min(c.y, rect.y + rect.height));
  const radiusPx = (Math.min(token.document.width, token.document.height) / 2) * (canvas.grid?.size ?? 100);
  return Math.max(0, Math.hypot(c.x - nx, c.y - ny) - radiusPx) / px;
}

export async function useCaltrops(item) {
  const actor = item?.actor;
  const token = actor?.getActiveTokens?.()?.[0];
  if (!token || !canvas?.ready) return ui.notifications.warn("⚠️ Токен бросающего не найден на сцене.");
  const px = pxPerMeter();
  const side = CALTROPS_SIZE_M * px;
  const placed = await placeAttackTemplate({ type: "rectangle", x: 0, y: 0, width: side, height: side }, "Чеснок");
  if (!placed) return null; // отменено (ПКМ)
  const b = placed.region.bounds;
  const rect = { x: b.x, y: b.y, width: b.width, height: b.height };
  const sb = Number(actor.system?.characteristics?.s?.bonus) || 0;
  const dist = edgeToRectMeters(token, rect, px);
  if (caltropsTooFar(dist, sb)) {
    ui.notifications.warn(`Чеснок: не дальше S.b = ${sb} м от себя (до зоны ${dist.toFixed(1)} м).`);
    return null;
  }
  if (!await spendActionPoints(actor, 1, { physical: true })) return null;
  await createCaltropsZone({ type: "rectangle", ...rect }, "Чеснок", { sceneId: canvas.scene.id });
  const qty = Number(item.system?.quantity) || 1;
  if (qty > 1) await item.update({ "system.quantity": qty - 1 });
  else await item.delete();
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">📌 Чеснок</div>
      <div class="roll-threshold">${esc(actor.name)} рассыпает Чеснок (полудействие): зона 2×2 м — Трудный Ландшафт −30, тест и при полном движении. Провал — падение, 1 непоглощаемый R в каждую ногу, до конца боя весь ландшафт −40. Жёсткая броня на ногах — без штрафов.</div></div>`
  });
  return true;
}
