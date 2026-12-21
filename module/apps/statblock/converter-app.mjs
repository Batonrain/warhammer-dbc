// module/apps/statblock/converter-app.mjs
// ════════════════════════════════════════════════════════════════════════
//  Окно «Конвертер профиля — текст → лист» (макет одобрен Сергеем 11.12).
//  Слева текст профиля на мини-языке Книги Жертв (parse.mjs), справа
//  предпросмотр, внизу «Проверка». «Создать актёра» собирает данные через
//  build.mjs и кладёт актёра в выбранную папку (подпапка по строке grp).
//  Открывается кнопкой в панели «Актёры» (только у Мастера).
//  Обратно, «лист → текст» — пункт «Скопировать профиль текстом» в меню актёра
//  той же панели (export.mjs).
// ════════════════════════════════════════════════════════════════════════

import { parseStatblocks, canCreate } from "./parse.mjs";
import { makeIndex, pickEntry, suggestEntry, buildActorPlan, unnaturalRatings } from "./build.mjs";
import { actorToStatblock, EXPORT_TYPES } from "./export.mjs";
import { TALENT_LIB_PACKS, TRAIT_LIB_PACKS } from "../../constants/library-packs.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { rescaleTraitByRating } from "../mechanics.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

const WEAPON_PACKS = ["warhammer-dbc.weapons"];
const CHAR_LABELS = { ws: "WS", bs: "BS", s: "S", t: "T", ag: "Ag", int: "Int", per: "Per", wp: "WP", fel: "Fel", inf: "Inf" };
const RANK_LABELS = { untrained: "Не обучен", knows: "Знает", trained: "Тренир.", veteran: "Опытный", expert: "Эксперт" };
const DMG_LETTER = { impact: "I", rending: "R", energy: "E", blast: "X", chemical: "C" };
const ZONE_LABELS = [["head", "голова"], ["body", "торс"], ["rightArm", "п. рука"], ["leftArm", "л. рука"], ["rightLeg", "п. нога"], ["leftLeg", "л. нога"]];
const TYPE_LABELS = { auto: "Авто (по Чертам)", character: "Персонаж (НПС)", daemon: "Демон" };

/** Индекс Талантов, Черт и Оружия из компендиумов: имена без загрузки документов. */
async function loadIndex() {
  const entries = [];
  const add = async (ids, kind) => {
    for (const id of ids) {
      const pack = game.packs.get(id);
      if (!pack) continue;
      const index = await pack.getIndex({ fields: ["system.hasRating", "system.damage", "system.penetration"] });
      for (const e of index) entries.push({ kind, id: e._id, pack: id, name: e.name,
        hasRating: !!e.system?.hasRating || /\(X\)/.test(e.name), damage: e.system?.damage, penetration: e.system?.penetration });
    }
  };
  await add(TALENT_LIB_PACKS, "talent");
  await add(TRAIT_LIB_PACKS, "trait");
  await add(WEAPON_PACKS, "weapon");
  return makeIndex(entries);
}

/** lookup для build.mjs. full — грузить документы (создание), иначе заглушки (предпросмотр). */
function makeLookup(index, { full }) {
  return {
    async find(kind, name, opt) {
      const e = pickEntry(index, kind, name, opt);
      if (!e) return null;
      if (!full) return { name: e.name, type: kind, system: { hasRating: e.hasRating, rating: 0,
        damage: e.damage, penetration: e.penetration } };
      const doc = await game.packs.get(e.pack)?.getDocument(e.id);
      if (!doc) return null;
      const data = doc.toObject();
      delete data._id;
      return data;
    },
    suggest: (kind, name) => suggestEntry(index, kind, name),
    rescale: full ? rescaleTraitByRating : undefined
  };
}

function propsText(w) {
  const known = w.props.map(p => {
    const def = WEAPON_PROPERTIES[p.key];
    const r = p.rating != null ? ` (${p.rating}${p.rating2 != null ? `/${p.rating2}` : ""})` : "";
    return (def?.label || p.key) + r;
  });
  return [...known, ...w.unknownProps].join(", ") || "–";
}

function skillText(sk) {
  const def = sk.group ? GROUP_SKILLS_DEF[sk.key] : SKILLS_DEF[sk.key];
  const spec = sk.specialties?.length ? ` (${sk.specialties.join(", ")})` : "";
  return `${def?.label || sk.key}${spec} — ${RANK_LABELS[sk.rank] || sk.rank}`;
}

/** Профиль + отчёт сборки → данные для шаблона. */
function profileVM(p, report) {
  const status = (kind, name) => report.found.some(f => f.kind === kind && f.name === name) ? "found" : "new";
  const unnat = unnaturalRatings(p.traits);
  const chars = Object.entries(CHAR_LABELS).map(([k, label]) => {
    const v = p.chars?.[k];
    return { label, value: v ?? "–", extra: unnat[k] ? `(${Math.floor((v || 0) / 10) + unnat[k]})` : "" };
  });
  const zones = p.armour?.zones;
  const armour = !zones ? "нет"
    : ZONE_LABELS.map(([k, l]) => `${l} ${zones[k] ?? 0}`).join(", ") + (p.armour.name ? ` (${p.armour.name})` : "");
  const created = new Map(report.created.map(c => [`${c.kind}:${c.name}`, c]));
  return {
    name: p.name || "(без имени)", wounds: p.wounds ?? "?", group: p.group, ok: canCreate(p),
    chars, armour,
    skills: p.skills.map(skillText).join(", ") || "—",
    talents: p.talents.map(t => ({ name: t.raw, status: status("talent", t.raw) })),
    traits: [
      ...p.traits.map(t => ({ name: t.raw, status: status("trait", t.raw) })),
      ...p.rules.filter(r => created.has(`trait:${r.name}`)).map(r => ({ name: r.name, status: "new" }))
    ],
    weapons: p.weapons.map(w => ({
      name: w.name, status: status("weapon", w.name),
      label: w.kind === "melee" && w.hands ? `${w.nameRu || w.name} (${w.hands})` : (w.nameRu || w.name),
      range: w.kind === "melee" ? (w.rangeText || "–") : (w.rangeText || w.range || "–"),
      damage: `${w.damage}${DMG_LETTER[w.damageType] ? ` ${DMG_LETTER[w.damageType]}` : ""}`,
      pen: w.pen, props: propsText(w), balance: w.kind === "melee" ? (w.balance ?? "–") : "–"
    })),
    gear: p.notes.e.join("; ")
  };
}

export class StatblockConverterApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "wh-statblock-converter",
    classes: ["warhammer-dbc", "wh-sbc"],
    window: { title: "Конвертер профиля — текст → лист", icon: "fa-solid fa-gear", resizable: true },
    position: { width: 1200, height: 760 }
  };

  static PARTS = {
    body: { template: "systems/warhammer-dbc/templates/apps/statblock-converter.hbs", root: true,
      scrollable: [".wh-sbc-preview", ".wh-sbc-check"] }
  };

  text = "";
  type = "auto";
  folder = "";
  /** Результат «Проверить»: [{ profile, plan }] или null. */
  checked = null;
  #index = null;

  async #getIndex() { return (this.#index ??= await loadIndex()); }

  async _prepareContext() {
    const folders = game.folders.filter(f => f.type === "Actor")
      .map(f => ({ id: f.id, label: [...f.ancestors].reverse().map(a => a.name).concat(f.name).join(" / ") }))
      .sort((a, b) => a.label.localeCompare(b.label, "ru"));
    const profiles = (this.checked ?? []).map(({ profile, plan }) => profileVM(profile, plan.report));
    const msgs = [];
    let found = { talent: 0, trait: 0, weapon: 0 };
    for (const { profile, plan } of this.checked ?? []) {
      const who = this.checked.length > 1 ? `${profile.name || "?"}: ` : "";
      for (const f of plan.report.found) if (f.kind in found) found[f.kind]++;
      for (const m of profile.messages) msgs.push({ level: m.level, text: who + m.text });
      for (const c of plan.report.created) {
        if (c.kind === "armor") continue;
        const hint = c.suggest ? ` Похоже на «${c.suggest}» — проверьте написание.` : "";
        msgs.push({ level: "warn", text: `${who}«${c.name}»: ${c.why}.${hint}` });
      }
      for (const t of plan.report.info) msgs.push({ level: "info", text: who + t });
    }
    const creatable = (this.checked ?? []).filter(c => canCreate(c.profile)).length;
    const errors = msgs.filter(m => m.level === "error").length;
    return {
      text: this.text,
      types: Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label, selected: value === this.type })),
      folders: folders.map(f => ({ ...f, selected: f.id === this.folder })),
      profiles, msgs,
      checked: !!this.checked,
      summary: this.checked && `${this.checked.length} ${plural(this.checked.length, "профиль", "профиля", "профилей")}. ` +
        `Найдено в компендиумах: Талантов ${found.talent}, Черт ${found.trait}, Оружия ${found.weapon}.`,
      errors, creatable,
      canCreate: creatable > 0,
      createLabel: creatable > 1 ? `Создать актёров (${creatable})` : "Создать актёра"
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    const area = el.querySelector("[name=text]");
    // Текст правят после «Проверить» — «Создать» должен разобрать его заново, а не старую проверку.
    area?.addEventListener("input", () => { this.text = area.value; this.checked = null; });
    el.querySelector("[name=type]")?.addEventListener("change", e => { this.type = e.target.value; if (this.checked) this.#check(); });
    el.querySelector("[name=folder]")?.addEventListener("change", e => { this.folder = e.target.value; });
    el.querySelector("[data-act=check]")?.addEventListener("click", () => this.#check());
    el.querySelector("[data-act=create]")?.addEventListener("click", ev => this.#create(ev.currentTarget));
    el.querySelector("[data-act=clear]")?.addEventListener("click", () => { this.text = ""; this.checked = null; this.render(); });
  }

  async #check() {
    const lookup = makeLookup(await this.#getIndex(), { full: false });
    const checked = [];
    for (const profile of parseStatblocks(this.text)) {
      checked.push({ profile, plan: await buildActorPlan(profile, lookup, { type: this.type }) });
    }
    this.checked = checked;
    this.render();
  }

  async #create(button) {
    if (!this.checked) await this.#check();
    const ready = this.checked.filter(c => canCreate(c.profile));
    if (!ready.length) return ui.notifications.warn("Нечего создавать: в профилях есть ошибки (см. «Проверка»).");
    button.disabled = true;
    const made = [], failed = [];
    // Глава — это сотни профилей и минуты работы: виден ход, а сбой на одном
    // профиле не обрывает остальные.
    const progress = ready.length > 1 ? ui.notifications.info("Конвертер: создаю актёров…", { progress: true }) : null;
    try {
      const lookup = makeLookup(await this.#getIndex(), { full: true });
      for (const [i, { profile }] of ready.entries()) {
        progress?.update({ pct: i / ready.length, message: `Конвертер: ${i + 1} из ${ready.length} — ${profile.name}` });
        let actor = null;
        try {
          const plan = await buildActorPlan(profile, lookup, { type: this.type });
          const folder = await groupFolder(this.folder || null, profile.group);
          actor = await Actor.create({ ...plan.actor, folder }, { wdbcNoSetup: true });
          if (!actor) { failed.push(profile.name); continue; }
          if (plan.items.length) await actor.createEmbeddedDocuments("Item", plan.items, { keepId: true });
          made.push(actor);
        } catch (err) {
          console.error(`warhammer-dbc | конвертер профиля: ${profile.name}`, err);
          failed.push(profile.name);
          // Актёр без предметов хуже отсутствующего: его легко принять за готового.
          await actor?.delete().catch(() => {});
        }
      }
    } finally {
      progress?.update({ pct: 1, message: "Конвертер: готово" });
      button.disabled = false;
    }
    if (failed.length) ui.notifications.error(`Конвертер: не создано ${failed.length} — ${failed.join(", ")}. Подробности в консоли (F12).`, { permanent: true });
    if (!made.length) return;
    ui.notifications.info(made.length > 10 ? `Конвертер: создано ${made.length}.`
      : `Конвертер: создано ${made.length} — ${made.map(a => a.name).join(", ")}.`);
    if (made.length === 1) made[0].sheet?.render(true);
  }
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Папка для актёра: подпапка grp внутри выбранной (создаётся при нужде), иначе сама выбранная. */
async function groupFolder(parentId, group) {
  if (!group) return parentId;
  const existing = game.folders.find(f => f.type === "Actor" && f.name === group && (f.folder?.id ?? null) === parentId);
  if (existing) return existing.id;
  const created = await Folder.create({ name: group, type: "Actor", folder: parentId });
  return created?.id ?? parentId;
}

/** «Скопировать профиль текстом»: лист → мини-язык в буфер обмена. */
async function copyStatblock(actor) {
  const index = await loadIndex();
  const text = actorToStatblock(actor, { known: (kind, name) => !!pickEntry(index, kind, name) });
  try {
    await game.clipboard.copyPlainText(text);
    ui.notifications.info(`Профиль «${actor.name}» скопирован текстом.`);
  } catch (err) {
    console.error("warhammer-dbc | профиль текстом", err);
    ui.notifications.error("Буфер обмена недоступен — профиль не скопирован.");
  }
}

/** Кнопка «Конвертер профиля» в панели «Актёры» и пункт «Скопировать профиль текстом» в меню актёра. */
export function registerStatblockConverterButton() {
  Hooks.on("getActorContextOptions", (app, options) => {
    const actorOf = li => game.actors.get(li.closest("[data-entry-id]")?.dataset.entryId);
    options.push({
      label: "Скопировать профиль текстом",
      icon: "fa-solid fa-file-export",
      visible: li => game.user.isGM && EXPORT_TYPES.has(actorOf(li)?.type),
      onClick: (event, li) => copyStatblock(actorOf(li))
    });
  });
  Hooks.on("renderActorDirectory", (app, html) => {
    if (!game.user?.isGM) return;
    const el = html?.[0] ?? html;
    if (!el?.querySelector || el.querySelector(".wh-sbc-open")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "wh-sbc-open";
    button.title = "Вставить профиль врага текстом (формат Книги Жертв) и создать актёра";
    button.innerHTML = `<i class="fa-solid fa-file-import"></i> Конвертер профиля`;
    button.addEventListener("click", ev => {
      ev.preventDefault();
      const open = foundry.applications.instances.get("wh-statblock-converter");
      (open ?? new StatblockConverterApp()).render({ force: true });
    });
    const header = el.querySelector(".directory-header .header-actions, .directory-header, .header-actions");
    if (header) header.appendChild(button);
    else el.prepend(button);
  });
}

