// module/sheets/planet-sheet.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЛИСТ ПЛАНЕТЫ — отдельный актор (Книга Пустоты v4, ответ 6А на V6-1).
//  Раскладка «Стойка», как у Звёздной системы. Данные актора — те же поля, что
//  у тела celestialBody (data/item/celestial-body.mjs), плюс system.systemUuid —
//  ссылка на Звёздную систему, в которой планета лежит. Тип актора и перенос
//  тел в акторов заводит Код; лист только показывает и правит поля.
// ════════════════════════════════════════════════════════════════════════════

import { BODY_TYPES, ZONES, BODY_SIZES, GRAVITY, CLIMATE, HABITABILITY } from "../constants/star-system.mjs";
import { whenEditable, onTab, onPortrait } from "./v2-helpers.mjs";
import { WarhammerStructuralSheet } from "./structural-sheet.mjs";
import { celestialBodyContext } from "./celestial-body-context.mjs";
import { linkedWarpRoutes } from "../apps/warp-route.mjs";
import { colonyIncome } from "../combat/colony-income.mjs";

const lab = (map, key) => (key && map[key] ? (map[key].label ?? map[key]) : "");

function onSystemOpen() {
  const uuid = this.actor.system.systemUuid;
  if (uuid) fromUuid(uuid).then(a => a?.sheet?.render(true)).catch(() => {});
}
function onRouteOpen(event, target) {
  const uuid = target.closest("[data-route-uuid]")?.dataset.routeUuid;
  if (uuid) fromUuid(uuid).then(item => item?.sheet?.render(true)).catch(() => {});
}
function onPlanetIncome(event, target) {
  return colonyIncome(this.actor, target.dataset.res);
}

export class WarhammerPlanetSheet extends WarhammerStructuralSheet {

  static DEFAULT_OPTIONS = {
    // star-system-sheet — тот же корпус и «Стойка», что у листа системы (styles/sheets/actor-housing.css,
    // ship-sheet.css); свои правки — по .planet-sheet.
    classes: ["warhammer-dbc", "sheet", "actor", "planet", "wh-holo", "star-system-sheet", "planet-sheet", "wh-slate", "cog-frame"],
    position: { width: 960, height: 760 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      tab: onTab,
      portrait: whenEditable(onPortrait),
      systemOpen: onSystemOpen,
      routeOpen: onRouteOpen,
      cbColonyIncome: whenEditable(onPlanetIncome)
    }
  };

  static PARTS = {
    body: { template: "systems/warhammer-dbc/templates/actor/planet-sheet.hbs", root: true, scrollable: [".sheet-body", ".b-rail"] }
  };

  static TABS = {
    primary: {
      initial: "overview",
      tabs: [
        { id: "overview",   label: "Обзор",     icon: "fas fa-globe" },
        { id: "population", label: "Население", icon: "fas fa-users" },
        { id: "resources",  label: "Ресурсы",   icon: "fas fa-gem" },
        { id: "void",       label: "Пустота",   icon: "fas fa-route" },
        { id: "notes",      label: "Записи",    icon: "fas fa-file-lines" }
      ]
    }
  };

  /** Жёлтая лампа — не разведано, красная — есть угроза. */
  _slateLeds() {
    const s = this.actor.system;
    return { amber: !s.scouted, red: !!String(s.threat || "").trim() };
  }

  /** Ядро гасит у зрителя все кнопки (DocumentSheetV2); перейти к системе он вправе. */
  _toggleDisabled(disabled) {
    super._toggleDisabled?.(disabled);
    for (const el of this.element.querySelectorAll('button[data-action="systemOpen"], button[data-action="routeOpen"]')) el.disabled = false;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.actor.system;
    const host = sys.systemUuid ? await fromUuid(sys.systemUuid).catch(() => null) : null;
    const siblings = (host?.items ?? [])
      .filter(i => i.type === "celestialBody")
      .map(i => ({ id: i.id, name: i.name }));
    Object.assign(context, celestialBodyContext(sys, siblings, context.isGM));

    const type = BODY_TYPES[sys.bodyType];
    context.planetSub = [type ? `${type.icon} ${type.label}` : "", lab(ZONES, sys.zone)].filter(Boolean).join(" · ");
    context.worldChips = [
      { label: lab(BODY_SIZES, sys.bodySize),   title: "Размер" },
      { label: lab(GRAVITY, sys.gravity),       title: "Гравитация" },
      { label: lab(CLIMATE, sys.climate),       title: "Климат" },
      { label: lab(HABITABILITY, sys.habitability), title: "Пригодность для жизни" }
    ].filter(c => c.label);
    context.richResources = context.cbResources.filter(r => r.value > 0).length;

    context.hostSystem = host ? { name: host.name, img: host.img } : null;
    context.systemRoutes = [];
    for (const r of host ? linkedWarpRoutes(host) : []) {
      const otherUuid = r.system.systemAUuid === host.uuid ? r.system.systemBUuid : r.system.systemAUuid;
      const other = otherUuid ? await fromUuid(otherUuid).catch(() => null) : null;
      context.systemRoutes.push({
        uuid: r.uuid, name: r.name, img: r.img,
        otherName: other?.name || (otherUuid ? "(система недоступна)" : "(второй конец не привязан)"),
        category: r.system.category?.label || "", stability: r.system.stability?.label || ""
      });
    }

    context.descriptionEnriched = await this._enrich(sys.description);
    context.gmNotesEnriched     = await this._enrich(sys.gmNotes);
    context.notesEnriched       = await this._enrich(sys.notes);
    return context;
  }
}
