// ════════════════════════════════════════════════════════════════════════
//  Хирургикон — окно имплантации (Warhammer DBC).
//  Ripperdoc-стиль: фигура по центру, слоты по системам тела по бокам.
//  Установка = создание предмета-импланта на акторе из компендиума,
//  снятие = удаление. Сторона Л/П — флаг предмета warhammer-dbc.bodySide.
//  Механику имплантов НЕ дублирует — использует те же классификатор/цвета,
//  что и вкладка ТЕЛО.
// ════════════════════════════════════════════════════════════════════════

import { mechadendritePorts, mechadendriteInstallWarning } from "../rules/mechadendrites.mjs";
import { buildBodyState, buildBodyLayers, buildImplantsSvg,
         classifyImplant, implantCatColor } from "../constants/body-map.mjs";
import { syncItemEffectsDisabled } from "./effects.mjs";
import { syncGrantedEquipment, syncLiveGrants } from "./mechanics.mjs";
import { planBothSidesInstall } from "./surgeon-plan.mjs";
import { frameKeyOf, frameInstallPlan } from "../rules/frames.mjs";
import { surgeonOrderPerks } from "../rules/legion-geneseed.mjs";
import { cultureKeyOf } from "../rules/legion-culture.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const NS = "warhammer-dbc";

const QUAL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
const IMPL_CAT = {
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус",
  mechOther: "Механикус", mechFrame: "Механикус: Фреймы", mechadendrite: "Механикус", bionic: "Бионика",
  "bionic-arm": "Бионика", "bionic-leg": "Бионика",
  cybernetic: "Кибернетика", psybernetic: "Псибернетика", archeotech: "Археотех",
  skitarii: "Скитарии", bioimplant: "Биоимплант", astartes: "Импланты Астартес",
};

// SVG-иконки систем (без эмодзи).
const IC = (body) => `<svg class="wh-surg-ic" viewBox="0 0 16 16" width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  brain:  IC(`<path d="M8 2.6C6 2.6 5 4 5 5.4 3.8 5.7 3.2 6.7 3.7 7.8 3 8.6 3.3 10 4.4 10.4 4.6 11.6 5.7 12.4 8 12.4V2.6Z"/><path d="M8 2.6C10 2.6 11 4 11 5.4 12.2 5.7 12.8 6.7 12.3 7.8 13 8.6 12.7 10 11.6 10.4 11.4 11.6 10.3 12.4 8 12.4"/>`),
  eye:    IC(`<path d="M2 8S4.4 4.2 8 4.2 14 8 14 8 11.6 11.8 8 11.8 2 8 2 8Z"/><circle cx="8" cy="8" r="2.1" fill="currentColor" stroke="none"/>`),
  skin:   IC(`<path d="M2.5 5.5C5 4 11 4 13.5 5.5M2.5 8C5 6.5 11 6.5 13.5 8M2.5 10.5C5 9 11 9 13.5 10.5"/>`),
  lungs:  IC(`<path d="M8 3v5"/><path d="M8 8H6C4.3 8 3.4 9.2 3.4 11l.2 2h2.6C7 15 8 14 8 12.4Z" fill="currentColor" fill-opacity="0.25"/><path d="M8 8h2c1.7 0 2.6 1.2 2.6 3l-.2 2h-2.6C9 15 8 14 8 12.4"/>`),
  heart:  IC(`<path d="M8 13.2S2.8 9.6 2.8 6.1A2.6 2.6 0 0 1 8 4.8 2.6 2.6 0 0 1 13.2 6.1C13.2 9.6 8 13.2 8 13.2Z" fill="currentColor" fill-opacity="0.3"/>`),
  bone:   IC(`<path d="M4.6 11.4 11.4 4.6"/><circle cx="3.4" cy="12.6" r="1.5"/><circle cx="4.9" cy="11.1" r="1.5"/><circle cx="12.6" cy="3.4" r="1.5"/><circle cx="11.1" cy="4.9" r="1.5"/>`),
  arm:    IC(`<path d="M4 3v4.5A3.5 3.5 0 0 0 7.5 11H13" stroke-width="1.6"/><circle cx="4" cy="3" r="1.3" fill="currentColor" stroke="none"/><circle cx="13" cy="11" r="1.6"/>`),
  leg:    IC(`<path d="M6 2.5V8l3.5 5.5" stroke-width="1.6"/><circle cx="6" cy="2.5" r="1.3" fill="currentColor" stroke="none"/><path d="M9.5 13.5H13"/>`),
  tent:   IC(`<path d="M2.5 13.5C5 13.5 5 9 8 9s3-4.5 5.5-6"/><circle cx="13.5" cy="3" r="1.6" fill="currentColor" stroke="none"/><circle cx="8" cy="9" r="1" fill="currentColor" stroke="none"/>`),
  chip:   IC(`<rect x="4" y="4" width="8" height="8" rx="1"/><path d="M4 7H2M4 9H2M12 7h2M12 9h2M7 4V2M9 4V2M7 12v2M9 12v2"/><rect x="6.5" y="6.5" width="3" height="3" fill="currentColor" stroke="none"/>`),
  // Силуэт — для имплантов «на всё тело» (комплекты брони, вживлённые в плоть).
  body:   IC(`<circle cx="8" cy="3.2" r="1.7"/><path d="M8 5v5M4.5 6.3 8 5.4l3.5.9M6 14l1-4M10 14l-1-4"/>`),
};

// Слоты по системам тела (kind из classifyImplant → система). null = «прочее».
const SYSTEMS = [
  { id: "cortex",  label: "Лобная кора",       icon: ICONS.brain, kinds: ["cranial"] },
  { id: "ocular",  label: "Окулярная система", icon: ICONS.eye,   kinds: ["eye"], sideable: true },
  { id: "respir",  label: "Дыхательная",       icon: ICONS.lungs, kinds: ["respirator", "lung"] },
  { id: "circ",    label: "Кровеносная",       icon: ICONS.heart, kinds: ["heart"] },
  { id: "skel",    label: "Скелет",            icon: ICONS.bone,  kinds: ["skeleton"] },
  { id: "skin",    label: "Кожа",              icon: ICONS.skin,  kinds: ["skin"] },
  { id: "arms",    label: "Руки",              icon: ICONS.arm,   kinds: ["arm"], sideable: true },
  { id: "legs",    label: "Ноги",              icon: ICONS.leg,   kinds: ["leg"], sideable: true },
  { id: "mech",    label: "Механодендриты",    icon: ICONS.tent,  kinds: ["mechadendrite"] },
  // «Всё тело» — комплекты, вживлённые целиком (Боевые Латы Скитарии).
  // Слот заведён 07.09.2026 по wdbc-tuh4: classifyImplant давно возвращал
  // kind:"fullbody", а системы под него не было — такой имплант не показывался
  // в Хирургеоне НИ В ОДНОМ слоте, включая «Прочее». Флаг «хирургически
  // установлен» ставит только это окно, поэтому имплант навсегда оставался
  // неактивным, и всё, что он выдаёт (у Лат — комплект брони), тут же
  // откатывалось назад syncGrantedEquipment. Отсюда жалоба «не работают латы
  // скитариев»: числа в карточке были верные, поставить их было некуда.
  { id: "fullbody", label: "Всё тело",          icon: ICONS.body,  kinds: ["fullbody"] },
  { id: "other",   label: "Прочее",            icon: ICONS.chip,  kinds: [null, "torso"] },
];

const NS_INST = "installed"; // флаг «хирургически установлен»
const kindOf = (item) => classifyImplant(item.name, item.system?.installed, item.system?.category)?.kind || null;

export class SurgeonWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["warhammer-dbc", "wh-holo", "wh-surgeon"],
    position: { width: 1020, height: 780 },
    window: { resizable: true }
  };

  static PARTS = {
    body: {
      template: "systems/warhammer-dbc/templates/apps/surgeon.hbs",
      root: true, scrollable: [".wh-surg-col"]
    }
  };

  constructor(actor, options = {}) {
    super({ id: `wh-surgeon-${actor.uuid.replaceAll(".", "-")}`, ...options });
    this.actorId = actor.uuid;   // uuid: у несвязанного токена свой актор, не заготовка мира
    this._lib = null;
  }
  get actor() { return fromUuidSync(this.actorId); }
  get title() { return `Хирургеон — имплантация — ${this.actor?.name || ""}`; }

  async close(options) {
    if (_surgeons.get(this.actorId) === this) _surgeons.delete(this.actorId);
    return super.close(options);
  }

  async _library() {
    if (this._lib) return this._lib;
    let docs = [];
    try { const p = game.packs.get(NS + ".implants"); if (p) docs = await p.getDocuments(); } catch (e) {}
    this._lib = docs.map(d => ({
      uuid: d.uuid, name: d.name,
      category: d.system?.category || "cybernetic",
      kind: classifyImplant(d.name, d.system?.installed, d.system?.category)?.kind || null,
    }));
    return this._lib;
  }

  async _prepareContext(options) {
    const actor = this.actor;
    if (!actor) return { missing: true };

    const items = actor.items.filter(i => i.type === "implant");
    const isInstalled = i => !!i.getFlag(NS, NS_INST);

    // Фигура строится ТОЛЬКО из установленных (флаг).
    const raw = items.filter(isInstalled).map(i => {
      const side = i.getFlag?.(NS, "bodySide");
      return { name: i.name, installed: i.system.installed || "", category: i.system.category || "cybernetic",
               side: (side === "left" || side === "right") ? side : undefined };
    });
    const bodyState = buildBodyState(raw);
    const impl = buildImplantsSvg(bodyState, this.actor.system.bodyType || "male", this.actor.system.race);

    const lib = await this._library();
    const ownedNames = new Set(items.map(i => i.name));   // всё, что уже на акторе

    const systems = SYSTEMS.map(sys => {
      const kset = new Set(sys.kinds);
      const inSys = i => kset.has(kindOf(i));
      const installed = items.filter(i => inSys(i) && isInstalled(i)).map(i => ({
        id: i.id, name: i.name,
        catColor: implantCatColor(i.system.category),
        quality: QUAL[i.system.quality] ?? "",
        side: i.getFlag?.(NS, "bodySide") || "",
      }));
      // «Со склада» — предметы на акторе, но не установленные.
      const owned = items.filter(i => inSys(i) && !isInstalled(i))
        .map(i => ({ id: i.id, name: i.name }))
        .sort((a, b) => a.name.localeCompare(b.name, "ru"));
      // Компендиум — сгруппировано по категории (детальная сортировка).
      // ПАРНЫЕ системы (глаза/руки/ноги) допускают ДВА экземпляра — по одному
      // на сторону. Раньше любой уже имеющийся на акторе имплант скрывался из
      // списка по имени, поэтому второй глаз/руку поставить было нельзя.
      const limit    = sys.sideable ? 2 : 1;
      const cntByName = {};
      for (const i of items) if (inSys(i)) cntByName[i.name] = (cntByName[i.name] || 0) + 1;
      const byCat = {};
      for (const d of lib) {
        if (!kset.has(d.kind)) continue;
        // Непарные — как раньше (по всему актору); парные — по числу в системе.
        if (sys.sideable ? ((cntByName[d.name] || 0) >= limit) : ownedNames.has(d.name)) continue;
        const lbl = IMPL_CAT[d.category] ?? d.category ?? "—";
        (byCat[lbl] = byCat[lbl] || []).push({ uuid: d.uuid, name: d.name });
      }
      const groups = Object.entries(byCat)
        .map(([label, arr]) => ({ label, items: arr.sort((a, b) => a.name.localeCompare(b.name, "ru")) }))
        .sort((a, b) => a.label.localeCompare(b.label, "ru"));
      // «Обе стороны одним действием» имеет смысл только пока СВОБОДНЫ обе
      // стороны — freeSide() до первой установки этой системы вернёт "left",
      // т.е. пока не установлено НИ одной этой системы (installed.length===0).
      // Если одна сторона уже занята — второй добирают только select-ом.
      const bothEligible = !!sys.sideable && installed.length === 0;
      // Мехадендриты: в счётчике слота — занятые порты Кибер-Мантии из максимума.
      const ports = sys.id === "mech" ? mechadendritePorts(actor) : null;
      const count = ports && ports.source !== "none"
        ? `порты ${ports.used}/${ports.max}` : installed.length;
      return { id: sys.id, label: sys.label, icon: sys.icon, sideable: !!sys.sideable,
               installed, count, bothEligible,
               portsWarn: ports ? ports.warnings.join("; ") : "",
               available: { owned, groups, has: owned.length > 0 || groups.length > 0 } };
    });

    const mid = Math.ceil(systems.length / 2);
    return {
      actorName: actor.name,
      layers: buildBodyLayers(bodyState, this.actor.system.bodyType || "male", this.actor.system.race),
      implantsBack: impl.back, implantsFront: impl.front,
      systemsL: systems.slice(0, mid), systemsR: systems.slice(mid),
      implantTotal: items.filter(isInstalled).length,
      orderPerks: surgeonOrderPerks(actor, cultureKeyOf(actor)),   // М3В: Серебряные Черепа / Железные Воины, Консорциум
    };
  }

  /**
   * Фреймы Кибернетики Механикум (rules/frames.mjs): «только один имплант этой
   * группы… при установке другого фрейма, предыдущий нужно извлечь», «недоступны
   * для Космодесантников», Максимус — только поверх другого фрейма. Прежний фрейм
   * извлекается сам (остаётся в снаряжении). false — ставить нельзя.
   */
  async _prepareFrameInstall(doc) {
    const key = frameKeyOf(doc);
    if (!key) return true;
    const actor = this.actor;
    const astartes = actor.system?.race === "astartes"
      || actor.items.some(i => i.type === "trait" && /^(astartes|астартес)(\s|\/|$)/i.test(String(i.name ?? "")));
    const frames = actor.items.filter(i => frameKeyOf(i) && i.getFlag(NS, NS_INST) && i.id !== doc.id);
    const plan = frameInstallPlan(key, { installed: frames.map(frameKeyOf), astartes });
    if (plan.blocked) { ui.notifications?.warn(`⚠ ${plan.reason}`); return false; }
    for (const old of frames.filter(i => plan.replace.includes(frameKeyOf(i)))) {
      await old.unsetFlag(NS, NS_INST);
      await syncItemEffectsDisabled(old, false);
      await syncGrantedEquipment(old);
      await syncLiveGrants(old);
      ui.notifications?.info(`Фрейм извлечён (в снаряжении): ${old.name}`);
    }
    return true;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;

    // Имплантировать: «own:<id>» — установить имеющийся (флаг); «lib:<uuid>» — создать из компендиума и установить.
    el.querySelectorAll("[data-install]").forEach(sel => sel.addEventListener("change", async e => {
      const v = e.target.value; if (!v) return;
      const [src, ref] = v.split(/:(.+)/);
      // Для парной системы (глаза/руки/ноги) сразу занимаем свободную сторону,
      // чтобы два одинаковых импланта не висели без Л/П и не путались.
      const sysId = e.target.dataset.install;   // data-install="{{id}}" — id системы
      const sysDef = SYSTEMS.find(s => s.id === sysId);
      const freeSide = () => {
        if (!sysDef?.sideable) return null;
        const kset = new Set(sysDef.kinds);
        const used = new Set(this.actor.items
          .filter(i => i.type === "implant" && kset.has(kindOf(i)) && i.getFlag(NS, NS_INST))
          .map(i => i.getFlag(NS, "bodySide")).filter(Boolean));
        return used.has("left") ? (used.has("right") ? null : "right") : "left";
      };
      // Порты Кибер-Мантии (rules/mechadendrites.mjs): не запрет, а подсказка —
      // ГМ ставит что угодно, перебор подсвечивают Хирургеон и лист.
      const warnPorts = it => {
        const msg = mechadendriteInstallWarning(this.actor, it);
        if (msg) ui.notifications?.warn(`⚠ ${msg}`);
      };
      if (src === "own") {
        const item = this.actor.items.get(ref);
        if (item) {
          if (!await this._prepareFrameInstall(item)) return this.render(false);
          warnPorts(item);
          const side = item.getFlag(NS, "bodySide") ? null : freeSide();
          await item.setFlag(NS, NS_INST, true);
          if (side) await item.setFlag(NS, "bodySide", side);
          // Установлен — довыдаём его Механику (эффекты + связанные атаки/снаряжение).
          await syncItemEffectsDisabled(item, true);
          await syncGrantedEquipment(item);
          await syncLiveGrants(item);   // Таланты «по Качеству» (Модуль Агрессии)
          ui.notifications?.info(`🔧 Имплантировано: ${item.name}`);
        }
      } else if (src === "lib") {
        const doc = await fromUuid(ref); if (!doc) return;
        if (!await this._prepareFrameInstall(doc)) return this.render(false);
        warnPorts(doc);
        const obj = doc.toObject(); delete obj._id;
        foundry.utils.setProperty(obj, `flags.${NS}.${NS_INST}`, true);
        const side = freeSide();
        if (side) foundry.utils.setProperty(obj, `flags.${NS}.bodySide`, side);
        await this.actor.createEmbeddedDocuments("Item", [obj]);
        ui.notifications?.info(`🔧 Имплантировано: ${doc.name}${side ? (side === "left" ? " (левый)" : " (правый)") : ""}`);
      }
      this.render(false);
    }));

    // «⚭ Обе стороны» — тот же выбранный в select протез сразу на left+right
    // одним действием (парные системы, пока СВОБОДНЫ обе стороны — см.
    // bothEligible в _prepareContext). Что именно создавать/обновлять решает
    // чистая planBothSidesInstall() (surgeon-plan.mjs); здесь — только
    // Foundry-вызовы по готовому плану.
    el.querySelectorAll("[data-both]").forEach(btn => btn.addEventListener("click", async () => {
      const sysId = btn.dataset.both;
      const sel = btn.closest(".wh-surg-install-row")?.querySelector("[data-install]");
      const v = sel?.value;
      if (!v) { ui.notifications?.warn("Сначала выберите протез в списке."); return; }
      const [src, ref] = v.split(/:(.+)/);
      const sysDef = SYSTEMS.find(s => s.id === sysId);
      if (!sysDef?.sideable) return;

      const kset = new Set(sysDef.kinds);
      const ownedInSystem = this.actor.items
        .filter(i => i.type === "implant" && kset.has(kindOf(i)) && !i.getFlag(NS, NS_INST))
        .map(i => ({ id: i.id, name: i.name }));
      const plan = planBothSidesInstall(src, ref, ownedInSystem);
      if (!plan) return;

      const sides = ["left", "right"];
      let installedName = "";

      if (plan.createFromLibCount) {
        const doc = await fromUuid(ref); if (!doc) return;
        installedName = doc.name;
        const objs = sides.map(side => {
          const obj = doc.toObject(); delete obj._id;
          foundry.utils.setProperty(obj, `flags.${NS}.${NS_INST}`, true);
          foundry.utils.setProperty(obj, `flags.${NS}.bodySide`, side);
          return obj;
        });
        const created = await this.actor.createEmbeddedDocuments("Item", objs);
        for (const it of created) { await syncItemEffectsDisabled(it, true); await syncGrantedEquipment(it); }
      } else {
        const ids = [...plan.installExisting];
        if (plan.cloneSourceId) {
          const source = this.actor.items.get(plan.cloneSourceId);
          if (!source) return;
          const obj = source.toObject(); delete obj._id;
          const [clone] = await this.actor.createEmbeddedDocuments("Item", [obj]);
          if (clone) ids.push(clone.id);
        }
        for (let idx = 0; idx < ids.length; idx++) {
          const item = this.actor.items.get(ids[idx]); if (!item) continue;
          installedName = item.name;
          await item.setFlag(NS, NS_INST, true);
          await item.setFlag(NS, "bodySide", sides[idx]);
          await syncItemEffectsDisabled(item, true);
          await syncGrantedEquipment(item);
          await syncLiveGrants(item);
        }
      }
      if (installedName) ui.notifications?.info(`🔧 Имплантировано на обе стороны: ${installedName}`);
      this.render(false);
    }));

    // Извлечь имплант (снять установку — предмет остаётся в снаряжении).
    el.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", async () => {
      const item = this.actor.items.get(b.dataset.remove); if (!item) return;
      await item.unsetFlag(NS, NS_INST);
      // Извлечён — гасим его Механику: эффекты и всё, что он выдавал, уходят
      // вместе с ним, пока не установят обратно.
      await syncItemEffectsDisabled(item, false);
      await syncGrantedEquipment(item);
      await syncLiveGrants(item);   // выданные им Таланты уходят вместе с ним
      ui.notifications?.info(`Имплант извлечён (в снаряжении): ${item.name}`);
      this.render(false);
    }));

    // Сторона Л/П.
    el.querySelectorAll("[data-side-btn]").forEach(b => b.addEventListener("click", async () => {
      const item = this.actor.items.get(b.dataset.item); if (!item) return;
      const side = b.dataset.sideBtn, cur = item.getFlag(NS, "bodySide");
      if (cur === side) await item.unsetFlag(NS, "bodySide"); else await item.setFlag(NS, "bodySide", side);
      this.render(false);
    }));

    // Открыть лист импланта.
    el.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
      this.actor.items.get(b.dataset.open)?.sheet?.render(true);
    }));
  }
}

// Одно окно Хирургеона на актора — та же схема, что у XpLogApp
// (module/apps/xp-log.mjs): повторный вызов поднимает уже открытое окно, а
// не плодит второй экземпляр с тем же DOM id (`wh-surgeon-${actor.id}`).
const _surgeons = new Map();

export function openSurgeon(actor) {
  if (!actor) return null;
  let app = _surgeons.get(actor.uuid);
  if (!app) { app = new SurgeonWindow(actor); _surgeons.set(actor.uuid, app); }
  app.render(true);
  return app;
}
