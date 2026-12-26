// module/regions/zone-place.mjs
// ════════════════════════════════════════════════════════════════════════
//  СТОЯЧАЯ ЗОНА ОТ ИГРОКА (аудит 25.12, порция 3, п.1).
//
//  Region с поведением создаёт только ГМ («Only GMs can create Regions with
//  Behaviors», ядро Foundry): игрок, ставивший «Остаётся», дым, Гравитонное,
//  Вихрь или Клеть, получал красный отказ — зоны нет, цели не отмечены.
//  Теперь все ставят эфемерный круг (create:false, тот же приём, что
//  regions/tech-zone.mjs), а Region создаёт ГМ по сокету. Клиент игрока ждёт
//  появления своей зоны на сцене (флаг zoneRequest) и получает её документ —
//  вызывающим (отметка целей, анимация, карточки) разница не видна.
// ════════════════════════════════════════════════════════════════════════

import { sendToGM } from "../helpers/gm-socket.mjs";

const NS = "warhammer-dbc";
export const ZONE_PLACE_ACTION = "zoneRegionPlace";
const WAIT_MS = 10000;
const MAX_RADIUS_M = 150;   // конус Пушки Инферно/Бедствогнемёта — 100 м
// Поведения, которые игрок может попросить: только стоячие зоны системы.
const ALLOWED_TYPES = new Set(["lingerZone", "gravitonZone", "difficultTerrain", "vortexZone"]);

/**
 * Поставить Region с поведением мышью.
 * @param {object} data  Данные Region (shapes — заготовка фигуры, позицию даёт мышь).
 * @param {object} [o]
 * @param {(full: object) => Promise<boolean|void>|boolean|void} [o.prepare]  Дописать данные по месту
 *   установки (направление дрейфа); false — отменить установку (Поток: шаблон дальше дальности).
 * @returns {Promise<RegionDocument|null>}  null — отменено, ставить некому или ГМ не ответил.
 */
export async function placeZoneRegion(data, { prepare } = {}) {
  if (!globalThis.canvas?.ready) throw new Error("Нет активной сцены");
  const { behaviors, ...look } = data;
  const preview = await canvas.regions.placeRegion(look, { create: false });
  if (!preview) return null;
  const full = { ...data, shapes: preview.toObject().shapes ?? data.shapes, behaviors };
  if (prepare && (await prepare(full)) === false) return null;
  const scene = canvas.scene;
  if (game.user.isGM) return (await scene.createEmbeddedDocuments("Region", [full]))[0] ?? null;
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Зону ставит МИ — его нет в игре.");
    return null;
  }
  const requestId = foundry.utils.randomID();
  const created = waitForZone(scene.id, requestId);
  sendToGM("zoneRegionPlace", { sceneId: scene.id, requestId, data: full });
  return created;
}

/** Ждать Region с нашим zoneRequest на сцене; не дождались — предупредить и вернуть null. */
function waitForZone(sceneId, requestId) {
  return new Promise(resolve => {
    let timer = null;
    const id = Hooks.on("createRegion", doc => {
      if (doc?.parent?.id !== sceneId || doc.flags?.[NS]?.zoneRequest !== requestId) return;
      clearTimeout(timer);
      Hooks.off("createRegion", id);
      resolve(doc);
    });
    timer = setTimeout(() => {
      Hooks.off("createRegion", id);
      ui.notifications?.warn("МИ не поставил зону — проверьте, что он в игре.");
      resolve(null);
    }, WAIT_MS);
  });
}

/** Поведения, что бьют или тянут: без стрелка/хозяина их не просит ни одно оружие и ни одна сила. */
const OWNED_TYPES = new Set(["lingerZone", "gravitonZone", "vortexZone"]);
const ownerOf = b => b?.system?.damageData?.attackerUuid || b?.system?.attackerUuid || b?.system?.ownerUuid || "";

/** uuid акторов, от чьего имени зона (стрелок, хозяин Вихря): просящий обязан ими владеть. */
export function zoneOwnerUuids(behaviors) {
  const out = new Set();
  for (const b of behaviors ?? []) {
    const s = b?.system ?? {};
    for (const u of [s.damageData?.attackerUuid, s.attackerUuid, s.ownerUuid]) if (typeof u === "string" && u) out.add(u);
  }
  return [...out];
}

/**
 * Проверка запроса игрока (чистая — тест test/regions/zone-place.test.mjs).
 * @returns {{ok: true, behaviors: object[], shapes: object[]} | {ok: false, reason: string}}
 */
export function checkZoneRequest(data, { pxPerMeter }) {
  const behaviors = Array.isArray(data?.behaviors) ? data.behaviors : [];
  const shapes = Array.isArray(data?.shapes) ? data.shapes : [];
  if (!behaviors.length || behaviors.length > 4) return { ok: false, reason: "поведений нет или слишком много" };
  if (!behaviors.every(b => ALLOWED_TYPES.has(b?.type))) return { ok: false, reason: "чужой вид поведения" };
  if (behaviors.some(b => OWNED_TYPES.has(b.type) && !ownerOf(b))) return { ok: false, reason: "у зоны нет стрелка" };
  if (!shapes.length || shapes.length > 2) return { ok: false, reason: "фигура" };
  const maxR = MAX_RADIUS_M * (Number(pxPerMeter) || 1);
  const safe = shapes.map(s => {
    const out = { ...s };
    for (const k of ["radius", "radiusX", "radiusY"]) if (Number(out[k]) > maxR) out[k] = maxR;
    return out;
  });
  return { ok: true, behaviors, shapes: safe };
}

/** Сокет (ГМ): создать зону по просьбе игрока. */
export async function createZoneRegion({ sceneId, requestId, data } = {}, requester) {
  if (!game.user.isGM) return null;
  const scene = game.scenes?.get(sceneId);
  if (!scene || typeof requestId !== "string") return null;
  const ppm = (Number(scene.grid?.size) || 100) / (Number(scene.grid?.distance) || 1);
  const verdict = checkZoneRequest(data, { pxPerMeter: ppm });
  if (!verdict.ok) { console.warn(`Warhammer DBC | ${ZONE_PLACE_ACTION} отклонён: ${verdict.reason}`); return null; }
  if (requester && !requester.isGM) {
    for (const uuid of zoneOwnerUuids(verdict.behaviors)) {
      const doc = await fromUuid(uuid).catch(() => null);
      const actor = doc?.actor ?? doc;
      if (!actor?.testUserPermission?.(requester, "OWNER")) {
        console.warn(`Warhammer DBC | ${ZONE_PLACE_ACTION} отклонён: просящий не владеет ${uuid}`);
        return null;
      }
    }
  }
  const top = Number(data.elevation?.top);
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: String(data.name || "Зона").slice(0, 80),
    shapes: verdict.shapes,
    color: (requester?.color ?? game.user.color).toString(),
    highlightMode: "coverage", displayMeasurements: true, visibility: CONST.REGION_VISIBILITY.ALWAYS,
    ...(top > 0 ? { elevation: { bottom: 0, top: Math.min(top, MAX_RADIUS_M) } } : {}),
    behaviors: verdict.behaviors,
    flags: { [NS]: { ...(data.flags?.[NS]?.psyZone ? { psyZone: String(data.flags[NS].psyZone) } : {}), zoneRequest: requestId } }
  }]);
  return region ?? null;
}
