// module/regions/tech-zone.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Незримый шаблон Техночуда (пачка Ж, книга стр. 376–392): «При активации
//  техножрец помещает незримый шаблон взрыва с радиусом до I.b м… Если центр
//  шаблона покидает дальность Техночуда, Процесс прекращается» — Проклятья и
//  Молитвы Пневматеургии (броня, оружие, техника в шаблоне) и подобные.
//
//  Данные — флаг Техночуда flags.warhammer-dbc.techZone = {
//    entries: [записи Конструктора] — что получает каждый, кто в шаблоне;
//    who: "highTechArmour" | "vehicle" | "all" — кого задевает (книга:
//      «высокотехнологичная броня», «техника»);
//    label: подпись копии на листе задетого;
//    weapon: { crit, jam } — сдвиг Пределов Крит. Провала и клина (rules/tech-zone-weapons.mjs)
//  }
//  Формулы записей («ceil(int/2)») считаются от I.b ТЕХНОЖРЕЦА в момент
//  активации (в поведении зоны хранится ib), а не от того, кто стоит в шаблоне.
//
//  Живой пересчёт — тот же приём, что у Рунической Вязи на помещение
//  (runic-weave-zone.mjs): задетому актору кладётся временная Черта с этими
//  записями (метка techZoneSource = uuid Region), вышел — снимается. Процесс
//  чуда закончился (sustained false) или чуда нет — Region удаляется. Пишет ГМ.
// ════════════════════════════════════════════════════════════════════════════

import { tokenDocsInRegion, blastCircleShape, pxPerMeter } from "../combat/templates.mjs";
import { highTechArmourAp } from "../rules/imperative-effects.mjs";
import { quelledWeapons } from "../rules/tech-zone-weapons.mjs";
import { esc } from "../helpers/utils.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";

// Без префикса пакета — см. комментарий у LINGER_ZONE_TYPE (linger-zone.mjs).
export const TECH_ZONE_TYPE = "techZone";
export const TECH_ZONE_FLAG = "techZone";
const NS = "warhammer-dbc";
const VALUE_FIELDS = ["value", "armourValue", "absorptionValue", "movementValue", "rating"];

export class TechZoneBehaviorType extends foundry.data.regionBehaviors.RegionBehaviorType {
  /** @override */
  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      techItemUuid: new fields.StringField({ initial: "", label: "Техночудо" }),
      casterUuid:   new fields.StringField({ initial: "", label: "Техножрец" }),
      ib:           new fields.NumberField({ initial: 0, integer: true, label: "I.b техножреца при активации" })
    };
  }
}

/* ─────────────────────────── чистые функции ─────────────────────────── */

/** Конфигурация шаблона чуда или null. */
export function techZoneConfig(item) {
  const z = item?.flags?.[NS]?.[TECH_ZONE_FLAG];
  return z && ((Array.isArray(z.entries) && z.entries.length) || z.weapon) ? z : null;
}

/** Записи для задетого: «int» в формулах — I.b техножреца числом. */
export function techZoneEntries(entries, ib) {
  const n = String(Math.max(0, Number(ib) || 0));
  return (entries ?? []).map(e => {
    const out = structuredClone(e);
    for (const k of VALUE_FIELDS)
      if (typeof out[k] === "string") out[k] = out[k].replace(/(?<![a-z.])int(?![a-z])/gi, n);
    return out;
  });
}

/** Задевает ли шаблон этого актора (who из конфигурации). */
export function techZoneAffects(actor, who = "all") {
  if (!actor) return false;
  if (who === "highTechArmour") return Object.values(highTechArmourAp(actor)).some(v => v > 0);
  if (who === "vehicle") return actor.type === "vehicle";
  return true;
}

/** Данные временной Черты задетого. */
export function techZoneCloneData(item, regionUuid, ib) {
  const z = techZoneConfig(item);
  return {
    name: `${z?.label || "Шаблон"}: ${item.name}`,
    type: "trait",
    img: item.img,
    system: { description: `<p>Задет незримым шаблоном Техночуда «${esc(item.name)}» (I.b техножреца ${Number(ib) || 0}).</p>` },
    flags: { [NS]: {
      techZoneSource: regionUuid,
      ...(z?.weapon ? { techZoneWeapon: { crit: Number(z.weapon.crit) || 0, jam: Number(z.weapon.jam) || 0, quell: !!z.weapon.quell } } : {}),
      mechanics: [{ id: "techZoneGroup000", operator: "AND", entries: techZoneEntries(z?.entries, ib) }]
    } }
  };
}

/* ─────────────────────────── Foundry ─────────────────────────── */

/**
 * Разместить шаблон радиусом I.b м мышью. Region с поведением создаёт только ГМ
 * («Only GMs can create Regions with Behaviors», ядро Foundry), поэтому игрок
 * ставит эфемерный круг (create:false), а сам шаблон по его центру создаёт
 * активный ГМ по сокету (action "techZonePlace", createTechZone).
 * @returns {Promise<boolean|"relayed">} false — отменено или ставить некому;
 *   "relayed" — запрос ушёл ГМу, шаблон появится после его ответа
 */
export async function placeTechZone(caster, item, ib) {
  if (!globalThis.canvas?.ready) return false;
  const meters = Math.max(1, Number(ib) || 0);
  const preview = await canvas.regions.placeRegion({
    name: `Шаблон: ${item.name}`, shapes: [blastCircleShape(meters, pxPerMeter())],
    color: game.user.color.toString(), highlightMode: "coverage", displayMeasurements: true,
    elevation: { bottom: 0, top: meters }
  }, { create: false });
  if (!preview) return false;
  const shape = preview.toObject().shapes?.[0] ?? {};
  const payload = { sceneId: canvas.scene.id, x: Number(shape.x) || 0, y: Number(shape.y) || 0,
    techItemUuid: item.uuid, casterUuid: caster.uuid, ib: Math.max(0, Number(ib) || 0) };
  if (game.user.isGM) return !!(await createTechZone(payload, game.user));
  if (!game.users?.activeGM) { ui.notifications?.warn("Шаблон Техночуда ставит МИ — его нет в игре."); return false; }
  sendToGM("techZonePlace", payload);
  return "relayed";
}

/**
 * Сторона ГМа: создать шаблон по запросу. Сверяет, что чудо принадлежит
 * техножрецу, просящий им владеет, у чуда есть шаблон; I.b — не выше I.b жреца +2
 * (Качество Железа и Катушки), радиус пересчитывается здесь, а не берётся с клиента.
 */
export async function createTechZone({ sceneId, x, y, techItemUuid, casterUuid, ib }, requester) {
  if (!game.user.isGM) return null;
  const scene = game.scenes?.get(sceneId);
  const caster = await fromUuid(casterUuid).catch(() => null);
  const item = await fromUuid(techItemUuid).catch(() => null);
  if (!scene || !caster || !item || item.parent?.uuid !== caster.uuid || !techZoneConfig(item)) return null;
  const owner = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  if (requester && !requester.isGM && !caster.testUserPermission?.(requester, owner)) return null;
  const maxIb = (Number(caster.system?.characteristics?.int?.bonus) || 0) + 2;
  const safeIb = Math.max(0, Math.min(Number(ib) || 0, maxIb));
  const meters = Math.max(1, safeIb);
  const ppm = (Number(scene.grid?.size) || 100) / (Number(scene.grid?.distance) || 1);
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: `Шаблон: ${item.name}`, color: (requester?.color ?? game.user.color).toString(),
    shapes: [{ type: "circle", x: Number(x) || 0, y: Number(y) || 0, radius: meters * ppm }],
    highlightMode: "coverage", displayMeasurements: true, visibility: CONST.REGION_VISIBILITY.ALWAYS, elevation: { bottom: 0, top: meters },
    behaviors: [{ name: item.name, type: TECH_ZONE_TYPE, system: { techItemUuid: item.uuid, casterUuid: caster.uuid, ib: safeIb } }]
  }]);
  return region ?? null;
}

/** Копия от шаблона этой сцены? (techZoneSource — uuid Region «Scene.<id>.Region.<id>»). */
export function ownZoneSource(src, scene) {
  if (!src) return false;
  const prefix = `${scene?.uuid ?? `Scene.${scene?.id}`}.`;
  return String(src).startsWith(prefix);
}

/** Акторы мира с копиями от шаблонов этой сцены, у которых на ней нет токена. */
export function strandedZoneHolders(worldActors, onScene, scene) {
  const here = new Set([...(onScene ?? [])].map(a => a?.uuid));
  return [...(worldActors ?? [])].filter(a => a && !here.has(a.uuid)
    && [...(a.items ?? [])].some(i => ownZoneSource(i?.flags?.[NS]?.techZoneSource, scene)));
}

function zonesOf(scene) {
  const out = [];
  for (const region of scene?.regions ?? []) for (const b of region.behaviors ?? [])
    if (b.type === TECH_ZONE_TYPE && !b.disabled) out.push({ region, behavior: b });
  return out;
}

// Прогоны по одной сцене идут строго друг за другом: два параллельных видели бы
// «копии нет» и клали бы две (ревью пачки Ж) — сдвиг Пределов и AP задвоился бы.
const _sweeps = new Map();

/** Прогон по сцене: снять погасшие шаблоны, раздать/снять копии задетым. Только активный ГМ. */
export function sweepTechZones(scene) {
  if (!game.users?.activeGM?.isSelf || !scene) return Promise.resolve();
  // Токены — документы сцены шаблона (tokenDocsInRegion), не канвас: сцена может
  // быть не той, что ГМ сейчас смотрит (мелочь ревью пачки Ж).
  const key = scene.uuid ?? scene.id;
  const run = (_sweeps.get(key) ?? Promise.resolve()).catch(() => {}).then(() => _sweepTechZones(scene));
  _sweeps.set(key, run);
  run.catch(() => {}).finally(() => { if (_sweeps.get(key) === run) _sweeps.delete(key); });
  return run;
}

async function _sweepTechZones(scene) {
  const desired = new Map();   // actorUuid → Map(regionUuid → {item, ib})
  for (const { region, behavior } of zonesOf(scene)) {
    const item = await fromUuid(behavior.system.techItemUuid).catch(() => null);
    const cfg = techZoneConfig(item);
    if (!item || !cfg || !item.system?.sustained) { await region.delete(); continue; }
    for (const token of tokenDocsInRegion(region)) {
      const a = token.actor;
      if (!a || !techZoneAffects(a, cfg.who)) continue;
      if (!desired.has(a.uuid)) desired.set(a.uuid, new Map());
      const mine = desired.get(a.uuid);
      // «Если броня в нескольких шаблонах, эффект не складывается» — одно чудо — одна копия.
      if ([...mine.values()].some(v => v.item.name === item.name)) continue;
      mine.set(region.uuid, { item, ib: behavior.system.ib });
    }
  }
  const actors = new Set(scene.tokens.contents.map(t => t.actor).filter(Boolean));
  // Ревью 01.12 п.2: связанный актор ушёл со сцены (токена тут нет) — его копии
  // от шаблонов ЭТОЙ сцены больше никто не снимет; снимаем здесь.
  for (const actor of strandedZoneHolders(globalThis.game?.actors ?? [], actors, scene)) {
    const drop = actor.items.filter(i => ownZoneSource(i.flags?.[NS]?.techZoneSource, scene)).map(i => i.id);
    if (drop.length) await actor.deleteEmbeddedDocuments("Item", drop);
  }
  for (const actor of actors) {
    const want = desired.get(actor.uuid) ?? new Map();
    // Только копии от шаблонов ЭТОЙ сцены: связанный актор может стоять и на другой
    // сцене со своим шаблоном — прогон здесь его копии там не снимает.
    const have = actor.items.filter(i => ownZoneSource(i.flags?.[NS]?.techZoneSource, scene));
    const drop = have.filter(i => !want.has(i.flags[NS].techZoneSource)).map(i => i.id);
    if (drop.length) await actor.deleteEmbeddedDocuments("Item", drop);
    const haveSrc = new Set(have.map(i => i.flags[NS].techZoneSource));
    const add = [...want].filter(([src]) => !haveSrc.has(src)).map(([src, { item, ib }]) => techZoneCloneData(item, src, ib));
    if (add.length) await actor.createEmbeddedDocuments("Item", add);
    // Усмирение Анимуса: вошёл в шаблон — стрелковое «заклинивает» (rules/tech-zone-weapons.mjs).
    if (add.some(d => d.flags?.[NS]?.techZoneWeapon?.quell)) {
      const jam = quelledWeapons(actor).map(w => ({ _id: w.id, "system.jammed": true }));
      if (jam.length) await actor.updateEmbeddedDocuments("Item", jam);
    }
  }
}

// Свой отложенный прогон на каждую сцену: общий debounce схлопывал бы вызовы по
// разным сценам в один. Правки предметов (погасший Процесс) приходят со сценой
// канваса — шаблоны на прочих сценах тоже перепроверяются.
const _debounced = new Map();
function scheduleSweep(scene) {
  if (!scene) return;
  const key = scene.uuid ?? scene.id;
  if (!_debounced.has(key)) _debounced.set(key, foundry.utils.debounce(() => sweepTechZones(scene), 150));
  _debounced.get(key)();
}
export function checkTechZones(scene) {
  const target = scene ?? globalThis.canvas?.scene;
  scheduleSweep(target);
  for (const other of globalThis.game?.scenes ?? []) if (other !== target && zonesOf(other).length) scheduleSweep(other);
}
