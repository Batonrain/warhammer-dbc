// module/regions/difficult-terrain.mjs
// ════════════════════════════════════════════════════════════════════════
//  Трудный Ландшафт — Region Behavior (нативные Зоны Foundry v13).
//  ГМ рисует зону на сцене штатным слоем Regions и вешает на неё поведение
//  «Трудный ландшафт»; галочки — свойства ландшафта из таблицы корбука
//  (стр. 29 «ДВИЖЕНИЕ»), каждая даёт готовый модификатор теста A+0 при
//  Беге/Натиске через зону (см. module/combat/movement-terrain.mjs).
//  Само наличие поведения на регионе = зона трудного ландшафта → SPD
//  уменьшается вдвое (реализовано через _getTerrainEffects: удваивает
//  стоимость хода в линейке движения токена, тот же механизм, что у
//  нативного поведения "Изменить стоимость движения").
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { SURE_TREAD_UNSLOWED_FLAG, sureTreadUnslowedActive } from "../rules/squat-traits.mjs";

// Без префикса пакета — см. комментарий у LINGER_ZONE_TYPE (module/regions/linger-zone.mjs).
import { psyQuakeTerrain } from "../rules/psy-fields.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import { placeZoneRegion } from "./zone-place.mjs";

export const DIFFICULT_TERRAIN_TYPE = "difficultTerrain";

// Таблица «Ландшафт — модификатор» (корбук, стр. 29). Ключ поля схемы →
// подпись чекбокса → модификатор теста A+0 при Беге/Натиске через зону.
export const TERRAIN_PROPS = [
  { key: "smoke",      label: "Дым или туман",       mod:  10 },
  { key: "mud",         label: "Грязь",                mod:   0 },
  { key: "bloodPool",   label: "Лужа воды или крови",  mod:   0 },
  { key: "dark",        label: "Тьма",                 mod: -10 },
  { key: "deepSnow",    label: "Глубокий снег",        mod: -10 },
  { key: "thicket",     label: "Густой подлесок",      mod: -10 },
  { key: "ice",         label: "Лёд",                  mod: -10 },
  { key: "crowd",       label: "Плотная толпа",        mod: -20 },
  { key: "corpses",     label: "Трупы",                mod: -20 },
  { key: "rubble",      label: "Обломки",              mod: -20 },
  { key: "earthquake",  label: "Землетрясение",        mod: -20 },
  // Чеснок (core стр. 261, rules/caltrops.mjs): не из таблицы стр. 29 — своя зона инструмента.
  { key: "caltrops",    label: "Чеснок",               mod: -30 }
];

export class DifficultTerrainBehaviorType extends foundry.data.regionBehaviors.RegionBehaviorType {

  /** @override */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = {};
    for (const p of TERRAIN_PROPS) {
      schema[p.key] = new fields.BooleanField({
        required: true, initial: false,
        label: `${p.label} (${p.mod >= 0 ? "+" : ""}${p.mod})`
      });
    }
    schema.extraMod = new fields.NumberField({
      required: true, integer: true, initial: 0, nullable: false,
      label: "Доп. модификатор", hint: "Ручная поправка МИ сверх таблицы (если ландшафт особый)."
    });
    return schema;
  }

  /* ---------------------------------------- */

  /** Активные свойства зоны с их подписями/модификаторами. */
  get activeProps() {
    return TERRAIN_PROPS.filter(p => this[p.key]);
  }

  /** Суммарный модификатор теста A+0 (свойства зоны + ручная поправка ГМа). */
  get totalModifier() {
    return this.activeProps.reduce((sum, p) => sum + p.mod, 0) + (Number(this.extraMod) || 0);
  }

  /** Подписи включённых свойств — для тултипа/чат-карточки. */
  get activeLabels() {
    return this.activeProps.map(p => p.label);
  }

  /* ---------------------------------------- */

  // Зона трудного ландшафта всегда удваивает стоимость хода — SPD ×0.5
  // по правилу (стр. 29), независимо от того, какие галочки включены.
  /** @override */
  _getTerrainEffects(token, segment, options) {
    // Надёжная Поступь (Скват) на 3+ Успеха: «Трудный Ландшафт вовсе не
    // замедляет его» — в этот Ход зона цену пути не удваивает (2-0f13).
    const stamp = token?.actor?.getFlag?.("warhammer-dbc", SURE_TREAD_UNSLOWED_FLAG);
    if (sureTreadUnslowedActive(stamp)) return [];
    return [{ name: "difficulty", difficulty: 2 }];
  }

  /* ---------------------------------------- */
  // Пересчёт спланированных путей движения при изменении настроек зоны —
  // тот же паттерн, что у нативного "Изменить стоимость движения"
  // (client/data/region-behaviors/increase-movement-cost.mjs).

  static async #onBehaviorViewed() { canvas.tokens?.recalculatePlannedMovementPaths(); }
  static async #onBehaviorUnviewed() { canvas.tokens?.recalculatePlannedMovementPaths(); }
  static async #onRegionBoundary(event) {
    if (!this.behavior.viewed) return;
    canvas.tokens?.recalculatePlannedMovementPaths();
  }

  /** @override */
  static events = {
    [CONST.REGION_EVENTS.BEHAVIOR_VIEWED]:   this.#onBehaviorViewed,
    [CONST.REGION_EVENTS.BEHAVIOR_UNVIEWED]: this.#onBehaviorUnviewed,
    [CONST.REGION_EVENTS.REGION_BOUNDARY]:   this.#onRegionBoundary
  };

  /** @inheritDoc */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (!("system" in changed) || !this.behavior.viewed) return;
    canvas.tokens?.recalculatePlannedMovementPaths();
  }
}

/**
 * Сырое инфо о трудном ландшафте под токеном (без учёта иммунитетов актора —
 * см. module/combat/movement-terrain.mjs effectiveTerrainInfo() для этого):
 * по-свойственный список включённых галочек со всех активных (не отключённых)
 * поведений «Трудный ландшафт» на регионах под токеном + сумма их «Доп.
 * модификатор» (extraMod не относится ни к одному свойству — не иммунится).
 * @param {TokenDocument} tokenDoc
 * @returns {{inTerrain: boolean, props: {key:string,label:string,mod:number}[], extraMod: number}}
 */
/**
 * Свойство оружия Дым (Smoke, wdbc-wlwf): «Блокирует зрение в области
 * поражения. Создаёт дымовую завесу радиусом X метров.» В таблице Трудного
 * Ландшафта (стр. 29) уже есть готовый чекбокс «Дым или туман» — здесь он
 * просто включается программно на новой персистентной зоне вместо того,
 * чтобы ГМ рисовал её вручную и щёлкал галочку. Блокировка обзора (движка
 * видимости в проекте нет, см. память doombc-lighting-engine-graymen-camo-
 * hook) — читает rules/perception.mjs через combat/perception-scene.mjs (wdbc-1rno.36).
 * @param {object} shape   blastCircleShape(meters, pxPerMeter()).
 * @param {string} [name]
 * @returns {Promise<RegionDocument|null>}  null — размещение отменено (ПКМ).
 */
export async function placeSmokeZone(shape, name = "Дым") {
  if (!canvas.ready) throw new Error("Нет активной сцены");
  const region = await placeZoneRegion({
    name,
    shapes: [shape],
    color: game.user.color.toString(),
    highlightMode: "coverage",
    displayMeasurements: true,
    visibility: CONST.REGION_VISIBILITY.ALWAYS,
    behaviors: [{
      name: "Трудный ландшафт (Дым)",
      type: DIFFICULT_TERRAIN_TYPE,
      system: { smoke: true }
    }]
  });
  if (!region) return null;

  await ChatMessage.create({
    speaker: { alias: "Система" },
    content: `<div class="wh-roll-result">
      <div class="roll-outcome">🌫️ Дымовая завеса «${esc(region.name)}» размещена — блокирует зрение в этой зоне:
      окно атаки само отмечает «Дым / туман», если линия атаки идёт через зону; свидетели и соратники за дымом не видят.</div>
    </div>`
  });

  return region;
}

/**
 * Дымовая зона в ЗАДАННОЙ точке — без ручной расстановки курсором (возврат QA 01.12:
 * Выхлопной Тормоз, Выгорающий Банк и Кадило ставили дым «на курсоре», и атака ждала клика).
 * Дым на самом стрелке/носителе — центр уже известен, спрашивать нечего.
 * @param {object} shape  blastCircleShape(meters, pxPerMeter()) с x/y центра
 * @returns {Promise<RegionDocument|null>}
 */
export async function createSmokeZone(shape, name = "Дым", { sceneId = null } = {}) {
  const scene = sceneId ? game.scenes?.get(sceneId) : canvas?.scene;
  if (!scene || (!sceneId && !canvas?.ready)) return null;
  // Region с поведением создаёт только ГМ (ядро Foundry) — игрок просит активного ГМа сокетом
  // (warhammer-dbc.mjs, action "smokeZonePlace"; тот же приём, что regions/tech-zone.mjs).
  if (!game.user.isGM) {
    if (!game.users?.activeGM) { ui.notifications?.warn("Дым ставит МИ — его нет в игре."); return null; }
    sendToGM("smokeZonePlace", { sceneId: scene.id, shape, name });
    return null;
  }
  // Радиус не больше 30 м: запрос игрока — не произвольная зона на всю сцену.
  const maxR = 30 * (canvas?.dimensions?.distancePixels ?? (canvas?.grid?.size ?? 100) / (canvas?.grid?.distance ?? 1));
  const safe = { ...shape };
  for (const k of ["radius", "radiusX", "radiusY"]) if (Number(safe[k]) > maxR) safe[k] = maxR;
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name,
    shapes: [safe],
    color: game.user.color.toString(),
    highlightMode: "coverage",
    displayMeasurements: true,
    visibility: CONST.REGION_VISIBILITY.ALWAYS,
    behaviors: [{ name: "Трудный ландшафт (Дым)", type: DIFFICULT_TERRAIN_TYPE, system: { smoke: true } }]
  }]);
  return region ?? null;
}

/**
 * Трудный Ландшафт (−N) в форме шаблона психосилы (Шторм Перемен, Борей, Тяжесть Мира) — Region ставит ГМ
 * (игрок просит сокетом «terrainZonePlace», module/socket-handlers.mjs).
 */
export async function createTerrainZone(shape, extraMod, name = "Трудный ландшафт", { sceneId = null } = {}) {
  const scene = sceneId ? game.scenes?.get(sceneId) : canvas?.scene;
  if (!scene || !shape?.type) return null;
  const mod = Math.max(-30, Math.min(0, Number(extraMod) || 0));
  if (!mod) return null;
  if (!game.user.isGM) {
    if (!game.users?.activeGM) { ui.notifications?.warn("Зону ставит МИ — его нет в игре."); return null; }
    sendToGM("terrainZonePlace", { sceneId: scene.id, shape, extraMod: mod, name });
    return null;
  }
  // Радиус не больше 60 м: запрос игрока — не произвольная зона на всю сцену.
  const maxR = 60 * (canvas?.dimensions?.distancePixels ?? (canvas?.grid?.size ?? 100) / (canvas?.grid?.distance ?? 1));
  const safe = { ...shape };
  for (const k of ["radius", "radiusX", "radiusY"]) if (Number(safe[k]) > maxR) safe[k] = maxR;
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: String(name || "Трудный ландшафт").slice(0, 80), shapes: [safe], color: "#8a6a4a",
    highlightMode: "coverage", displayMeasurements: true, visibility: CONST.REGION_VISIBILITY.ALWAYS,
    behaviors: [{ name: `Трудный ландшафт (${mod})`, type: DIFFICULT_TERRAIN_TYPE, system: { extraMod: mod } }]
  }]);
  return region ?? null;
}

/**
 * Зона Чеснока 2×2 м (rules/caltrops.mjs) в заданном месте — Region ставит ГМ
 * (игрок просит сокетом «caltropsZonePlace», module/socket-handlers.mjs).
 * @param {{type:"rectangle",x:number,y:number,width:number,height:number}} shape
 */
export async function createCaltropsZone(shape, name = "Чеснок", { sceneId = null } = {}) {
  const scene = sceneId ? game.scenes?.get(sceneId) : canvas?.scene;
  if (!scene) return null;
  if (!game.user.isGM) {
    if (!game.users?.activeGM) { ui.notifications?.warn("Зону ставит МИ — его нет в игре."); return null; }
    sendToGM("caltropsZonePlace", { sceneId: scene.id, shape, name });
    return null;
  }
  // Только прямоугольник не больше 2×2 м (с запасом на округление): запрос игрока — не произвольная зона.
  const unit = canvas?.dimensions?.distancePixels ?? (canvas?.grid?.size ?? 100) / (canvas?.grid?.distance ?? 1);
  const side = 2 * unit * 1.01;
  const safe = { type: "rectangle", x: Number(shape?.x) || 0, y: Number(shape?.y) || 0,
    width: Math.min(Number(shape?.width) || side, side), height: Math.min(Number(shape?.height) || side, side) };
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: String(name || "Чеснок").slice(0, 80),
    shapes: [safe],
    color: "#8a8a8a",
    highlightMode: "coverage",
    displayMeasurements: true,
    visibility: CONST.REGION_VISIBILITY.ALWAYS,
    behaviors: [{ name: "Трудный ландшафт (Чеснок)", type: DIFFICULT_TERRAIN_TYPE, system: { caltrops: true } }]
  }]);
  return region ?? null;
}

export function getTerrainInfoForToken(tokenDoc) {
  const regions = tokenDoc?.regions;
  // Сотрясение (rules/psy-fields.mjs): земля под ногами — Землетрясение −40.
  const quake = psyQuakeTerrain(tokenDoc?.actor);
  if (!quake && (!regions || !regions.size)) return { inTerrain: false, props: [], extraMod: 0 };
  const props = quake ? [{ key: "earthquake", label: "Землетрясение (Сотрясение)", mod: quake }] : [];
  let extraMod = 0;
  let any = !!quake;
  for (const region of regions ?? []) {
    for (const behavior of region.behaviors) {
      if (behavior.type !== DIFFICULT_TERRAIN_TYPE || behavior.disabled) continue;
      any = true;
      extraMod += Number(behavior.system.extraMod) || 0;
      props.push(...behavior.system.activeProps);
    }
  }
  return { inTerrain: any, props, extraMod };
}
