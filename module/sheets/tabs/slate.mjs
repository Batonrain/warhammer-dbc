// module/sheets/tabs/slate.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Поведение раскладки «Стойка»: режим развития, раскрытие строк, поиск по
//  своим талантам и силам, шаг Характеристики или Навыка кнопкой.
//
//  Почти всё здесь — состояние окна, а не актора: классы на корне листа и на
//  строках. После перерисовки его возвращает applySlateState. Перерисовку
//  просит один devToggle: в режиме развития у вкладок другая разметка.
// ════════════════════════════════════════════════════════════════════════════

import { CHAR_IMP_STEPS, SKILL_RANK_STEPS, addAdvTalent, setCharImprovement, setGroupEntryField, setSkillRank } from "./advance.mjs";
import { esc } from "../../helpers/utils.mjs";
import { resourcePoolValue } from "../../rules/resource-pools.mjs";
import { searchKey } from "../../rules/psy-schools.mjs";
import { whenEditable } from "../v2-helpers.mjs";
import { editAptitudes } from "../../apps/aptitude-picker.mjs";
import { editPatron } from "../../apps/patron-picker.mjs";
import { openArchetypePicker } from "../archetype-picker.mjs";
import { dropElite, openElitePicker } from "../elite-picker.mjs";
import { openLegionPicker } from "../legion-picker.mjs";

/** Новое состояние окна: по одному на открытый лист. */
export const newSlateState = () => ({
  dev: false, afford: false, capsAll: false, infamy: false, focus: false, price: "",
  open: new Set(), closedSchools: new Set(), find: {}
});

/** Кнопка → что она открывает: поле состояния, где стоит класс, как он называется. */
const TOGGLES = {
  affordToggle:  { key: "afford",  cls: "afford",       attr: "aria-pressed" },
  infamyToggle:  { key: "infamy",  cls: "infamy-open",  attr: "aria-expanded" },
  focusEdit:     { key: "focus",   cls: "focus-open",   attr: "aria-expanded" },
  capsAll:       { key: "capsAll", cls: "caps-all",     attr: "aria-expanded", host: ".caps-panel" }
};

function applyToggle(root, action, on) {
  const { cls, attr, host } = TOGGLES[action];
  for (const el of host ? root.querySelectorAll(host) : [root]) el.classList.toggle(cls, on);
  for (const btn of root.querySelectorAll(`[data-action="${action}"]`)) btn.setAttribute(attr, String(on));
}

const toggle = action => function () {
  const { key } = TOGGLES[action];
  this._slate[key] = !this._slate[key];
  applyToggle(this.element, action, this._slate[key]);
};

// ── Режим развития ──────────────────────────────────────────────────────────

function onDevToggle() {
  this._slate.dev = !this._slate.dev;
  this._slate.price = "";
  // Строки ручной правки живут только в режиме, закрывать их вместе с ним.
  for (const row of [...this._slate.open]) if (!/^(talent|trait):/.test(row)) this._slate.open.delete(row);
  return this.render();
}

/** Подсветить строки с этой ценой, остальные погасить. Пустая категория снимает подсветку. */
export function paintPrice(root, cat) {
  root.classList.toggle("apt-dim", !!cat);
  for (const row of root.querySelectorAll(".adv-cell[data-cat], .adv-row[data-cat]")) row.classList.toggle("apt-hit", !!cat && row.dataset.cat === cat);
  for (const btn of root.querySelectorAll('[data-action="priceCat"]')) btn.setAttribute("aria-pressed", String(btn.dataset.price === cat));
}

function onPriceCat(event, target) {
  this._slate.price = target.dataset.price;
  paintPrice(this.element, this._slate.price);
}

/** Соседний шаг в списке ступеней; null — дальше некуда. */
export function shiftStep(steps, current, dir) {
  const keys = Object.keys(steps);
  return keys[Math.max(0, keys.indexOf(current)) + dir] ?? null;
}

/** Купить следующий шаг или вернуть последний. Опыт и отказы считает tabs/advance.mjs. */
export async function advStep(actor, { scope, key, index, dir }) {
  const by = Number(dir) < 0 ? -1 : 1;
  if (scope === "char") {
    const next = shiftStep(CHAR_IMP_STEPS, actor.system.characteristics?.[key]?.improvement || "none", by);
    return next !== null && setCharImprovement(actor, key, next);
  }
  if (scope === "group") {
    const entry = actor.system.groupSkills?.[key]?.[Number(index)];
    const next  = entry ? shiftStep(SKILL_RANK_STEPS, entry.rank || "untrained", by) : null;
    return next !== null && setGroupEntryField(actor, key, Number(index), "rank", next);
  }
  const next = shiftStep(SKILL_RANK_STEPS, actor.system.skills?.[key]?.rank || "untrained", by);
  return next !== null && setSkillRank(actor, key, next);
}

// −/+ у счётчиков стойки (Сергей 26.12, М1Б): поле data-path в пределах 0…data-max (пусто — без потолка).
export function counterStepValue(cur, delta, max) {
  const top = max === "" || max == null ? Infinity : Number(max);
  return Math.max(0, Math.min(top, (Number(cur) || 0) + Number(delta)));
}
function onCounterStep(event, target) {
  const { path, delta, max } = target.dataset;
  // Пул читаем как лист (М1Б): пустой resourcePools у Трофеев/Рун ещё живёт в старом поле, ввод сверх предела прижат.
  const pool = path.match(/^system\.resourcePools\.(.+)$/)?.[1];
  const cur = pool ? resourcePoolValue(this.actor, pool) : foundry.utils.getProperty(this.actor, path);
  return this.actor.update({ [path]: counterStepValue(cur, delta, max) });
}
// Досье, «🏠 Побывал дома» (М3В, Проклятье Земли): отсчёт 20 лет заново.
async function onEarthHomeVisit() {
  const { earthCurseHomeVisit } = await import("../../combat/earth-curse.mjs");
  return earthCurseHomeVisit(this.actor);
}
function onAdvStep(event, target) { return advStep(this.actor, target.dataset); }
function onTalentManualAdd()      { return addAdvTalent(this.actor); }

// ── Строки: раскрыть, перейти по ссылке ─────────────────────────────────────

const rowNodes = (root, row) => root.querySelectorAll(`:is(.adv-row, .adv-cell, .char-extra)[data-row="${CSS.escape(row)}"]`);

function applyRow(root, row, open) {
  for (const node of rowNodes(root, row)) node.classList.toggle("open", open);
  for (const btn of root.querySelectorAll(`[data-action="rowOpen"][data-row="${CSS.escape(row)}"]`))
    btn.setAttribute("aria-expanded", String(open));
}

function onRowOpen(event, target) {
  const { row } = target.dataset, { open } = this._slate, on = !open.has(row);
  // Правка Характеристики занимает строку под всей полосой, поэтому открыта одна.
  if (on && row.startsWith("char:"))
    for (const other of [...open]) if (other.startsWith("char:")) { open.delete(other); applyRow(this.element, other, false); }
  if (on) open.add(row); else open.delete(row);
  applyRow(this.element, row, on);
}

/** Ссылка между Талантом и его Чертой: нужная вкладка и раскрытая строка на виду. */
function onSlateJump(event, target) {
  const { to, row } = target.dataset;
  const input = this.element.querySelector(`.tab[data-tab="${to}"] .pane-find`);
  if (input?.value) { input.value = ""; this._slate.find[to] = ""; findOwned(input); }
  this.changeTab(to, "primary");
  this._slate.open.add(row);
  applyRow(this.element, row, true);
  rowNodes(this.element, row)[0]?.scrollIntoView({ block: "nearest" });
}

function onItemSheetOpen(event, target) {
  this.actor.items.get(target.dataset.itemId)?.sheet?.render(true);
}

/** Карточка Таланта или Черты в чат: название и правило. */
export function itemCardHtml(item) {
  const { benefit, specialization } = item.system ?? {};
  const name = `${esc(item.name)}${item.type === "talent" && specialization ? ` (${esc(specialization)})` : ""}`;
  // Правило книги приходит из компендиума простым текстом с редкой разметкой;
  // игрок правит его на листе предмета, поэтому в чат идёт экранированным.
  const text = String(benefit ?? "").replace(/<[^>]+>/g, " ").trim();
  return `<div class="wh-poss-card" style="--gc:#4dffa6"><div class="wh-poss-card-h">${name}</div>`
    + `<div class="wh-poss-card-r">${text ? esc(text) : "Описание не заполнено, см. книгу."}</div></div>`;
}

function onItemToChat(event, target) {
  const item = this.actor.items.get(target.dataset.itemId);
  if (item) return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), content: itemCardHtml(item) });
}

// ── «Мистика»: школы ────────────────────────────────────────────────────────

function onSchoolToggle(event, target) {
  const group = target.closest(".psy-school"), { closedSchools } = this._slate, key = group.dataset.school;
  const closed = !closedSchools.has(key);
  if (closed) closedSchools.add(key); else closedSchools.delete(key);
  applySchool(group, closed);
}

function applySchool(group, closed) {
  group.classList.toggle("closed", closed);
  group.querySelector('[data-action="schoolToggle"]')?.setAttribute("aria-expanded", String(!closed));
}

/** Поиск силы: находки видны и в свёрнутой школе, без запроса она снова свёрнута. */
export function findPower(input) {
  const q = searchKey(input.value), panel = input.closest(".psy-powers-panel");
  if (!panel) return;
  panel.classList.toggle("finding", !!q);
  let total = 0;
  for (const group of panel.querySelectorAll(".psy-school")) {
    const rows = [...group.querySelectorAll("[data-find-text]")];
    let hits = 0;
    for (const row of rows) {
      const hit = row.dataset.findText.includes(q);
      row.classList.toggle("miss", !hit);
      if (hit) hits += 1;
    }
    group.hidden = !hits;
    const btn = group.querySelector('[data-action="schoolToggle"]'), count = group.querySelector(".psy-school-head em");
    if (btn) btn.disabled = !!q;
    if (count) count.textContent = q ? `${hits} из ${rows.length}` : String(rows.length);
    total += hits;
  }
  const none = panel.querySelector(".psy-none");
  if (none) none.hidden = !q || !!total;
}

/** Поиск по своим талантам и чертам: пустые разделы прячутся вместе со строками. */
export function findOwned(input) {
  const q = searchKey(input.value), pane = input.closest(".adv-pane");
  if (!pane) return;
  for (const row of pane.querySelectorAll("[data-find-text]")) row.hidden = !!q && !row.dataset.findText.includes(q);
  for (const group of pane.querySelectorAll(".adv-group"))
    group.hidden = !!q && !group.querySelector("[data-find-text]:not([hidden])");
}

// ── Объявления и восстановление ─────────────────────────────────────────────

/** Для любого листа со вкладками «Бой» и «Мистика». */
export const SHARED_ACTIONS = { capsAll: toggle("capsAll"), focusEdit: toggle("focusEdit"), schoolToggle: onSchoolToggle };

/** Только раскладка Персонажа. */
export const SLATE_ACTIONS = {
  devToggle: onDevToggle,
  counterStep: whenEditable(onCounterStep),
  earthHomeVisit: whenEditable(onEarthHomeVisit),
  affordToggle:  toggle("affordToggle"),
  priceCat: onPriceCat,
  infamyToggle:  toggle("infamyToggle"),
  rowOpen: onRowOpen,
  slateJump: onSlateJump,
  itemSheetOpen: onItemSheetOpen,
  itemToChat: whenEditable(onItemToChat),
  advStep: whenEditable(onAdvStep),
  patronOpen: whenEditable(function () { return editPatron(this.actor); }),
  aptitudesOpen: whenEditable(function () { return editAptitudes(this.actor); }),
  archetypeOpen: whenEditable(function () { return openArchetypePicker(this.actor); }),
  legionOpen: whenEditable(function () { return openLegionPicker(this.actor, (list, source) => this._createTraitsFromList(list, source)); }),
  eliteAdd: whenEditable(function () { return openElitePicker(this.actor); }),
  eliteDrop: whenEditable(function (event, target) { return dropElite(this.actor, target.dataset); }),
  talentManualAdd: whenEditable(onTalentManualAdd)
};

// Ядро гасит у зрителя всё, что похоже на поле или кнопку (DocumentSheetV2,
// _toggleDisabled). Раскрыть строку, найти силу и посмотреть цены он вправе.
const VIEW_ONLY = [
  "devToggle", "affordToggle", "priceCat", "infamyToggle", "rowOpen", "slateJump",
  "itemSheetOpen", "raceOpen", "subraceOpen", "xpLogOpen", "capsAll", "focusEdit", "schoolToggle", "abilityDetail", "gearModsToggle"
].map(a => `button[data-action="${a}"]`).concat(".pane-find", ".psy-find").join(", ");

/** Включить зрителю то, что только показывает. Зовёт лист из _toggleDisabled: ядро гасит кнопки уже после _onRender. */
export function enableViewControls(root) {
  for (const el of root.querySelectorAll(VIEW_ONLY)) el.disabled = false;
}

/** Вернуть состояние окна на свежую разметку и повесить поиск. */
export function applySlateState(sheet) {
  const root = sheet.element, state = sheet._slate;
  root.classList.toggle("dev", state.dev);
  for (const [action, { key }] of Object.entries(TOGGLES)) applyToggle(root, action, state[key]);
  for (const row of state.open) applyRow(root, row, true);
  paintPrice(root, state.price);
  for (const group of root.querySelectorAll(".psy-school"))
    if (state.closedSchools.has(group.dataset.school)) applySchool(group, true);

  for (const input of root.querySelectorAll(".pane-find, .psy-find")) {
    const tab = input.closest(".tab")?.dataset.tab, find = input.matches(".psy-find") ? findPower : findOwned;
    input.value = state.find[tab] ?? "";
    if (input.value) find(input);
    input.addEventListener("input", () => { state.find[tab] = input.value; find(input); });
    // Строка поиска не поле актора: её change не должен отправлять форму листа.
    input.addEventListener("change", ev => ev.stopPropagation());
  }
}
