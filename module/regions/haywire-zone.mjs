// module/regions/haywire-zone.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Поле ЭМИ на карте (Haywire (X), core стр. 168; crb пачка А п.7).
//
//  Попадание создаёт сферу радиусом X; мощность 1d10 бросается один раз на
//  поле и каждый Раунд падает на 2 (rules/haywire-field.mjs). Задетые в момент
//  попадания получают эффект кнопкой «ЭМИ по отмеченным целям»/«Применить урон»
//  как раньше; этот Region — то, что остаётся после: кто войдёт в поле позже,
//  получает его ТЕКУЩУЮ мощность (combat/damage.mjs::_applyHaywire, раз на актора).
//
//  Region с поведением создаёт только ГМ (ядро Foundry) — кнопку «Оставить поле»
//  жмёт Мастер, как и Гравитонную зону. Прогон новичков — у активного ГМа по
//  движению токенов (scene-live-recalc), затухание — на смене Раунда.
// ═══════════════════════════════════════════════════════════════════════════

import { roundsPassed } from "../rules/rounds-passed.mjs";
import { tokenDocsInRegion, blastCircleShape, pxPerMeter } from "../combat/templates.mjs";
import { haywireFieldPowerAfter, haywireFieldAlive, haywireFieldNewcomers } from "../rules/haywire-field.mjs";
import { esc } from "../helpers/utils.mjs";

// Foundry v14: системный тип без префикса пакета (см. LINGER_ZONE_TYPE).
export const HAYWIRE_ZONE_TYPE = "haywireZone";

export class HaywireZoneBehaviorType extends foundry.data.regionBehaviors.RegionBehaviorType {
  /** @override */
  static defineSchema() {
    const f = foundry.data.fields;
    return {
      // Текущая мощность поля (1d10 при попадании, −2 за Раунд).
      power: new f.NumberField({ required: true, initial: 0, min: 0, integer: true }),
      radiusMeters: new f.NumberField({ required: true, initial: 0, min: 0 }),
      // Книжный нестандартный урон «ЭМИ Шторма» по Машинам (rating2 оружия).
      damage2: new f.StringField({ required: true, initial: "" }),
      weaponName: new f.StringField({ required: true, initial: "" }),
      // uuid акторов, кому эффект поля уже применён (повторно не применяется).
      affected: new f.ArrayField(new f.StringField())
    };
  }
}

/**
 * Разместить поле мышью (только ГМ). affected — кто уже получил эффект этим
 * попаданием (отмеченные цели карточки).
 * @returns {Promise<RegionDocument|null>}
 */
export async function placeHaywireZone({ power, radius, damage2 = "", weaponName = "", affected = [] }) {
  if (!game.user.isGM) { ui.notifications?.warn("Поле ЭМИ на карте ставит МИ."); return null; }
  if (!canvas?.ready) return null;
  if (!haywireFieldAlive(power)) { ui.notifications?.info("Мощность поля 0 — оставлять нечего."); return null; }
  const meters = Math.max(1, Number(radius) || 0);
  const region = await canvas.regions.placeRegion({
    name: `Поле ЭМИ: ${weaponName || "Haywire"}`,
    shapes: [blastCircleShape(meters, pxPerMeter())],
    color: "#4fa8ff", highlightMode: "coverage", displayMeasurements: true, visibility: CONST.REGION_VISIBILITY.ALWAYS,
    elevation: { bottom: 0, top: meters },
    behaviors: [{ name: "Поле ЭМИ", type: HAYWIRE_ZONE_TYPE,
      system: { power: Number(power) || 0, radiusMeters: meters, damage2, weaponName, affected } }]
  });
  if (!region) return null;
  await ChatMessage.create({ speaker: { alias: "Система" }, content: `<div class="wh-roll-result">
    <div class="roll-outcome">📡 Поле ЭМИ «${esc(weaponName || "Haywire")}» оставлено на карте: ${meters} м, мощность <b>${power}</b>,
    затухает на 2 за Раунд. Кто войдёт в поле, получит его текущую мощность.</div></div>` });
  await sweepHaywireZones(region.parent);
  return region;
}

function zonesOf(scene) {
  const out = [];
  for (const region of scene?.regions ?? []) for (const b of region.behaviors ?? [])
    if (b.type === HAYWIRE_ZONE_TYPE && !b.disabled) out.push({ region, behavior: b });
  return out;
}

const _sweeps = new Map();

/** Новичкам в поле — эффект текущей мощности. Только активный ГМ, по сцене по очереди. */
export function sweepHaywireZones(scene) {
  if (!game.users?.activeGM?.isSelf || !scene || !zonesOf(scene).length) return Promise.resolve();
  const key = scene.uuid ?? scene.id;
  const run = (_sweeps.get(key) ?? Promise.resolve()).catch(() => {}).then(() => _sweep(scene));
  _sweeps.set(key, run);
  run.catch(() => {}).finally(() => { if (_sweeps.get(key) === run) _sweeps.delete(key); });
  return run;
}

async function _sweep(scene) {
  const { _applyHaywire } = await import("../combat/damage.mjs");
  const { hasWeaponPropertyImmunity } = await import("../combat/weapon-properties.mjs");
  for (const { region, behavior } of zonesOf(scene)) {
    const s = behavior.system;
    const inside = tokenDocsInRegion(region).map(t => t.actor).filter(Boolean);
    const fresh = haywireFieldNewcomers(inside.map(a => a.uuid), s.affected);
    if (!fresh.length) continue;
    await behavior.update({ "system.affected": [...(s.affected ?? []), ...fresh] });
    const notes = [];
    for (const uuid of fresh) {
      const a = inside.find(x => x.uuid === uuid);
      notes.push(`<div class="roll-threshold"><b>${esc(a.name)}</b>: ${hasWeaponPropertyImmunity(a, "haywire")
        ? "иммунитет к ЭМИ" : await _applyHaywire(a, s.radiusMeters, s.damage2, s.power)}</div>`);
    }
    await ChatMessage.create({ speaker: { alias: "Система" }, content: `<div class="wh-roll-result">
      <div class="roll-header">📡 Поле ЭМИ «${esc(s.weaponName || "Haywire")}»: вошли в поле (мощность ${s.power})</div>${notes.join("")}</div>` });
  }
}

/** Смена Раунда: поля слабеют на 2 за Раунд; рассеявшееся удаляется. Только ГМ. */
export async function decayHaywireZones(combat, changed) {
  // Один активный ГМ, иначе при двух ГМах поле теряло бы −4 за Раунд (ревью 01.12 п.8).
  if (!game.users?.activeGM?.isSelf) return;
  const rounds = roundsPassed(combat, changed);
  if (!rounds) return;
  for (const scene of game.scenes ?? []) {
    const gone = [];
    for (const { region, behavior } of zonesOf(scene)) {
      const next = haywireFieldPowerAfter(behavior.system.power, rounds);
      if (!haywireFieldAlive(next)) { gone.push(region.id); continue; }
      await behavior.update({ "system.power": next });
    }
    if (gone.length) await scene.deleteEmbeddedDocuments("Region", gone);
  }
}

/** Бой кончился — поля, считающие Раунды, снимаются (как Гравитонные). */
export async function clearAllHaywireZones() {
  if (!game.users?.activeGM?.isSelf) return;
  for (const scene of game.scenes ?? []) {
    const ids = zonesOf(scene).map(z => z.region.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", [...new Set(ids)]);
  }
}

export const checkHaywireZones = foundry.utils.debounce(scene => sweepHaywireZones(scene ?? canvas.scene), 150);

/** Кнопка карточки ЭМИ: «Оставить поле ЭМИ на карте». */
export function haywireFieldButtonHtml({ power, radius, damage2 = "", weaponName = "", affected = [] }) {
  if (!(Number(radius) > 0) || !haywireFieldAlive(power)) return "";
  return `<button class="wh-haywire-field-btn" type="button" data-power="${Number(power) || 0}" data-radius="${Number(radius) || 0}"
    data-dmg2="${esc(damage2)}" data-weapon-name="${esc(weaponName)}" data-affected="${esc(affected.join(","))}"
    title="Поле остаётся на карте и затухает на 2 за Раунд; вошедшие позже получают его текущую мощность (ставит МИ)">📡 Оставить поле ЭМИ на карте (${Number(radius)} м)</button>`;
}
