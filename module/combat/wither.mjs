// module/combat/wither.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Увядание / Wither (малая психосила Тауматургии): «растения в ауре PR×2 м
//  гибнут» — заросли из Трудного Ландшафта становятся обычной местностью.
//  При удавшейся манифестации у зон Трудного Ландшафта (regions/difficult-
//  terrain.mjs) в радиусе снимается свойство «Густой подлесок» (thicket);
//  остальные свойства зоны (грязь, обломки…) остаются. Регионы правит ГМ —
//  у игрока запрос уходит сокетом witherThicket (module/socket-handlers.mjs).
//  Проклятье Праха (Wither Hex) — другая сила: itemHasName сравнивает имя целиком.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { DIFFICULT_TERRAIN_TYPE } from "../regions/difficult-terrain.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";

const num = v => Number(v) || 0;
const scenePpm = scene => (num(scene?.grid?.size) || 100) / (num(scene?.grid?.distance) || 1);

export const isWitherPower = power => itemHasName(power, "Wither") || itemHasName(power, "Увядание");

/** Радиус ауры в метрах: PR×2. */
export const witherRadiusM = pr => Math.max(0, num(pr)) * 2;

/**
 * Точки круга для проверки «зона хоть краем в ауре»: центр и два кольца по 16 точек.
 * Region не умеет пересекать фигуры — только testPoint, как у шаблонов (combat/templates.mjs).
 */
export function circleSamplePoints({ x, y }, radiusPx) {
  const pts = [{ x, y }];
  for (const k of [0.5, 1]) for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    pts.push({ x: x + Math.cos(a) * radiusPx * k, y: y + Math.sin(a) * radiusPx * k });
  }
  return pts;
}

/** Поведения «Густой подлесок» сцены, зона которых задевает круг. */
export function thicketBehaviorsInCircle(scene, center, radiusPx) {
  const pts = circleSamplePoints(center, radiusPx);
  const out = [];
  for (const region of scene?.regions ?? []) {
    const hits = typeof region.testPoint === "function"
      && pts.some(p => region.testPoint({ ...p, elevation: num(center.elevation) }));
    if (!hits) continue;
    for (const b of region.behaviors ?? []) {
      if (b.type === DIFFICULT_TERRAIN_TYPE && !b.disabled && b.system?.thicket) out.push(b);
    }
  }
  return out;
}

/** ГМ: снять «Густой подлесок» в круге. @returns {Promise<number>} сколько зон изменено */
export async function clearWitherThicket({ sceneId, x, y, radiusM }) {
  if (!game.user?.isGM) return 0;
  const scene = game.scenes?.get(sceneId);
  if (!scene) return 0;
  const list = thicketBehaviorsInCircle(scene, { x: num(x), y: num(y) }, num(radiusM) * scenePpm(scene));
  for (const b of list) await b.update({ "system.thicket": false });
  return list.length;
}

/** Удавшаяся манифестация: Увядание ли это — тогда убрать заросли. @returns {Promise<boolean>} */
export async function psyWitherOnSuccess(actor, power, { epr = 0 } = {}) {
  if (!isWitherPower(power)) return false;
  const token = actor?.getActiveTokens?.()?.[0];
  const radiusM = witherRadiusM(epr);
  if (!token || !radiusM) return true;
  const payload = { sceneId: token.document?.parent?.id ?? canvas?.scene?.id, x: token.center.x, y: token.center.y, radiusM };
  let text;
  if (game.user.isGM) {
    const n = await clearWitherThicket(payload);
    text = n ? `Заросли в ${radiusM} м гибнут: у ${n} ${n === 1 ? "зоны" : "зон"} снят «Густой подлесок».` : `Зарослей Трудного Ландшафта в ${radiusM} м нет.`;
  } else if (game.users?.activeGM) {
    sendToGM("witherThicket", payload);
    text = `Заросли в ${radiusM} м гибнут: «Густой подлесок» у зон снимается (через ГМа).`;
  } else text = `Заросли в ${radiusM} м гибнут — ГМа в игре нет, зоны поправьте вручную.`;
  await postTestCard(actor, { title: `${esc(power.name)} — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold" style="font-size:0.88em;">${text}</div>`] }, { sound: false });
  return true;
}
