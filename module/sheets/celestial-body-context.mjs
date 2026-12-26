// module/sheets/celestial-body-context.mjs
// Общий контекст листа небесного тела: лист предмета celestialBody (тело внутри
// Звёздной системы) и лист Планеты-актора (planet-sheet.mjs) показывают одни поля.

import { BODY_TYPES, ZONES, STAR_CLASSES, BODY_SIZES, GRAVITY,
         ATMOSPHERE_PRESENCE, ATMOSPHERE_TYPE, CLIMATE, HABITABILITY, ALLEGIANCE,
         XENOS_SPECIES, RESOURCE_TYPES, RESOURCE_ICONS,
         WORLD_CLASSES, WORLD_ENVIRONMENTS, TITHE_GRADES } from "../constants/star-system.mjs";
import { abundanceLevel } from "../rules/ship-survey.mjs";

const opts = obj => Object.entries(obj).map(([key, v]) => ({ key, label: v.label ?? v }));

/**
 * Поля cb* для шаблона тела.
 * @param {object} sys     system тела
 * @param {{id:string,name:string}[]} siblings  другие тела той же системы (выбор орбиты)
 * @param {boolean} gm
 */
export function celestialBodyContext(sys, siblings, gm) {
  // Улучшения, видимые зрителю (открытые — всегда; скрытые — после разведки; тайные — после раскрытия).
  const visImps = (sys.improvements || []).filter(im => gm || (im.secret ? sys.revealed : (im.hidden ? sys.scouted : true)));
  const impBonus = {};
  for (const im of visImps) for (const k in (im.res || {})) impBonus[k] = (impBonus[k] || 0) + Number(im.res[k] || 0);
  return {
    cbBodyTypes:    Object.entries(BODY_TYPES).map(([key, v]) => ({ key, label: v.label, icon: v.icon })),
    cbZones:        opts(ZONES),
    cbStarClasses:  opts(STAR_CLASSES),
    cbBodySizes:    opts(BODY_SIZES),
    cbGravity:      opts(GRAVITY),
    cbAtmPres:      opts(ATMOSPHERE_PRESENCE),
    cbAtmType:      opts(ATMOSPHERE_TYPE),
    cbClimate:      opts(CLIMATE),
    cbHabit:        opts(HABITABILITY),
    cbAllegiance:   opts(ALLEGIANCE),
    cbXenos:        opts(XENOS_SPECIES),
    cbWorldClasses: opts(WORLD_CLASSES),
    cbWorldEnv:     opts(WORLD_ENVIRONMENTS),
    cbTithe:        opts(TITHE_GRADES),
    cbResources: Object.entries(RESOURCE_TYPES).map(([key, v]) => ({
      key, label: v.label, cat: v.cat, icon: RESOURCE_ICONS[key] || "", bonus: impBonus[key] || 0,
      value: Number(sys.resources?.[key]) || 0,
      level: Number(sys.resources?.[key]) > 0 ? abundanceLevel(sys.resources[key])?.label || "" : ""
    })),
    cbImprovements: visImps.map(im => ({
      name: im.name, desc: im.desc,
      flag: gm ? (im.secret ? "Тайное" : im.hidden ? "скрыто до разведки" : "") : "",
      dim: gm && (im.secret ? !sys.revealed : (im.hidden ? !sys.scouted : false)),
      bonus: Object.entries(RESOURCE_TYPES).filter(([k]) => Number(im.res?.[k])).map(([k, v]) => `${v.label} +${im.res[k]}`).join(", ")
    })),
    cbParents:    siblings,
    cbHasXenos:   sys.allegiance === "xenos" || sys.xenosSpecies,
    cbIsGM:       gm,
    // Разведка: ГМ видит всё; игрок — только после разведки тела.
    cbScouted:    gm || !!sys.scouted,
    // Секретные данные (оборона / истинная природа) — ГМ всегда, игрок — после раскрытия.
    cbShowSecret: gm || !!sys.revealed,
    // «Доход колонии» — есть численность населения (Таблица Дохода колонии).
    cbHasColony:  !!String(sys.population?.size || "").trim()
  };
}
