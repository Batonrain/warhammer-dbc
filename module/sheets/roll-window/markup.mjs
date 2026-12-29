// module/sheets/roll-window/markup.mjs
// Разметка окна проверки: справа чек, слева особые тесты. Строки чистые, живая часть в test-window.mjs.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { INFAMY_BOOST_STEP } from "../../rules/infamy-boost.mjs";
import { DIFFICULTY_STEPS, DEFAULT_DIFFICULTY } from "../../rules/difficulty.mjs";
import { testTargetList } from "../../rules/test-kind.mjs";
import { SENSES } from "../../rules/awareness-talents.mjs";
import { COMMERCE_COUNTER_CHARS, opposedSide } from "../../rules/opposed-skill.mjs";
import { esc } from "../../helpers/utils.mjs";
import { signed, field } from "../attack/fields.mjs";
import { extraRow, numberInput, menuItem, menuGroup, offButton } from "../attack/receipt.mjs";

const totalOf = (actor, key) => Number(actor.system.characteristics?.[key]?.total) || 0;

export const charOptions = (actor, current) => Object.entries(CHARACTERISTICS).map(([k, m]) =>
  `<option value="${k}"${k === current ? " selected" : ""} data-num="${totalOf(actor, k)}" data-text="${esc(m.label)}">${m.abbr}</option>`).join("");

/** Строка чека со списком. data-text у первого варианта включает свой список вместо системного (option-popup.mjs). */
const pickLine = (id, caption, options, { title = "", cls = "" } = {}) => `
    <div class="wa-line wa-pick${cls}"${title ? ` title="${esc(title)}"` : ""}><label for="${id}">${caption}</label><select id="${id}">${options}</select></div>`;
const difficultyLine = id => pickLine(id, "Сложность", DIFFICULTY_STEPS.map((s, i) =>
  `<option value="${s.value}"${s.value === DEFAULT_DIFFICULTY ? " selected" : ""}${i ? "" : ' data-text=""'}>${signed(s.value)}</option>`).join(""), { cls: " wa-step" });
const optionsOf = list => list.map(o => `<option value="${esc(o.key)}">${esc(o.label)}</option>`).join("");

/** «— Adepta Sororitas / Адепта Сороритас» → «— Адепта Сороритас»: отступ вложенности остаётся. */
const ruFactions = list => optionsOf(list.map(o => ({ ...o, label: o.label.replace(/^([\s—]*).* \/ /, "$1") })));
const factionLine = pick => pickLine("social-faction-select", "Собеседник",
  `<option value="" data-text="">не из ваших групп</option>${pick.own.length ? `<optgroup label="Группы ваших Талантов">${ruFactions(pick.own)}</optgroup>` : ""}`
  + `<optgroup label="Все фракции">${ruFactions(pick.all)}</optgroup>`,
  { title: "Собеседника нет на сцене токеном: укажите его группу, и Связи, Репутация, Враг и Ненависть сработают по ней" });
const senseLine = () => pickLine("sense-select", "Чувство", `<option value="" data-text="">любое</option>${optionsOf(SENSES)}`,
  { title: "С выбором работают поправки именно этого чувства: Оглох, Резонанс, Усиленные Чувства" });

/** Свои бонусы и штрафы (sources.mjs::ownMods) пунктами меню. */
export const ownItems = (mods, prefix = "") => mods.map((m, i) => menuItem({
  key: `${prefix}own:${i}`, name: m.label, note: m.note, num: m.value ? signed(m.value) : "", checked: m.checked,
  attrs: `class="own-mod" data-value="${m.value}"${m.halve ? ' data-halve="1"' : ""}${m.word ? ` data-word="${esc(m.word)}"` : ""}${
    m.ruleId ? ` data-rule-id="${esc(m.ruleId)}"` : ""}${m.setChar ? ` data-set-char="${esc(m.setChar)}"` : ""}`
}));
const OWN_TITLE = "Ваши Черты, Таланты и снаряжение";
export const ownGroup = (mods, prefix = "") => menuGroup(OWN_TITLE, ownItems(mods, prefix));
/** Та же группа первого теста; witch — пояснение Ведьмоискателя, если он к месту. */
const ownMenuItems = (mods, witch) => [...ownItems(mods),
  ...(witch ? [menuItem({ key: "witchfinder", attrs: 'id="witchfinder-psychic"', name: "Ведьмоискатель", note: witch })] : [])];
export const ownMenu = (mods, witch) => menuGroup(OWN_TITLE, ownMenuItems(mods, witch));

/** Ассистенты: кто рядом и может помочь. picked — уже помогает, why — почему нельзя. */
export const helperItems = (list, prefix = "") => `<h4>Ассистенты</h4>${list.map(({ uuid, name, picked, why }) => menuItem({
  key: `${prefix}as:${uuid}`, attrs: `class="helper" data-uuid="${esc(uuid)}"`, name, num: "+10", note: why ?? "", checked: picked, disabled: !!why
})).join("") || '<p class="wa-none">Рядом никто не поможет. Помощника можно перетащить в окно.</p>'}`;

const MODIFIER = "Модификатор";
const manualItem = (id, on) => menuItem({ key: `x:${id}`, name: MODIFIER, note: "своё число", checked: !!on });
const find = '<input class="wa-find" type="search" placeholder="Найти" aria-label="Найти условие" autocomplete="off"/>';
const addButton = (id, menuId) => `<button type="button" class="wa-add" id="${id}" aria-expanded="false" aria-controls="${menuId}"><span>Условие или поправка</span><small></small></button>`;

/** Чем отвечает соперник: сначала то, что велит книга, дальше любая Характеристика по решению ГМа. */
export function answerOptions(skillKey, charKey, foe, { current = "", numbers = false } = {}) {
  const row = (value, label, total) =>
    `<option value="${value}"${value === current ? " selected" : ""} data-num="${numbers ? total : ""}">${esc(label)}</option>`;
  const chars = keys => keys.map(k => row(k, CHARACTERISTICS[k].label, totalOf(foe, k))).join("");
  if (skillKey === "commerce") return chars(COMMERCE_COUNTER_CHARS);
  const side = opposedSide(skillKey, charKey);
  const total = side.skillKey ? foe.system.skills?.[side.skillKey]?.total ?? -20 : totalOf(foe, side.charKey);
  return row("", side.skillKey ? side.label : CHARACTERISTICS[side.charKey]?.label ?? side.charKey, total)
    + chars(Object.keys(CHARACTERISTICS).filter(k => side.skillKey || k !== side.charKey));
}

const valueField = (id, caption, value, { text = false, size = "" } = {}) => `
    <label class="wa-field${size ? ` wa-${size}` : ""}"><span class="wa-cap">${caption}</span><input id="${id}" type="${text ? "text" : "number"}" value="${esc(value)}" class="wa-val"/></label>`;
const tick = (id, text) => `<label class="wa-tick"><input type="checkbox" id="${id}"/><span>${text}</span></label>`;
const kindBlock = (kind, title, on, body) => `
      <section class="wa-kind" id="${kind}-block"${on ? "" : " hidden"}>
        <header><span>${title}</span>${offButton(`k:${kind}`, title)}</header>${body}
      </section>`;

function opposedBody({ foe, owner }) {
  const foes = [
    foe ? `<option value="target" selected data-text="Система бросит за него сама или спросит его игрока.">${esc(foe.name)}, ваша цель на сцене</option>` : "",
    `<option value="hand"${foe ? "" : " selected"} data-text="Порог и бросок соперника назовёт МИ.">Вписать числа</option>`,
    '<option value="none" data-text="В чат уйдёт только ваш бросок.">Сравнить самим</option>'
  ].join("");
  const who = owner ? field("opposed-who", "Кто бросает за него",
    `<option value="player" selected data-text="Ему придёт окно с этим тестом, итог сравним после его броска.">${esc(owner.name)}</option><option value="system">Система, сразу</option>`) : "";
  return `
        <div class="wa-fields">${field("opposed-foe", "Соперник", foes, { size: "wide" })}</div>
        <div class="wa-fields" data-foe="target">${field("opposed-counter-char", "Чем отвечает", "")}${who}</div>
        <div class="wa-fields" data-foe="hand">${valueField("opposed-threshold", "Порог соперника", "")}${valueField("opposed-roll", "Его бросок", "")}
          ${tick("opposed-their-unnatural", "У него Сверхъестественная Характеристика")}</div>
        ${foe ? "" : '<p class="wa-note">Возьмите соперника в цель (T) до броска, и система бросит за него сама.</p>'}
        ${tick("kind-opposed-safe", "Безопасный: Провалы проигравшего не считать")}`;
}

function combinedBody({ actor, charKey }) {
  const totals = ({ value, charKey: c }) => (value.startsWith("skill:") ? actor.system.skills?.[value.slice(6)]?.total ?? -20 : totalOf(actor, c));
  const group = (label, kind) => `<optgroup label="${label}">${testTargetList().filter(t => t.value.startsWith(kind))
    .map(t => `<option value="${esc(t.value)}" data-num="${totals(t)}">${esc(t.label)}</option>`).join("")}</optgroup>`;
  return `
        <div class="wa-fields">${field("cmb-b-target-select", "Второй тест",
          `<option value="">Выберите Навык или Характеристику</option>${group("Навыки", "skill:")}${group("Характеристики", "char:")}`, { size: "wide" })}</div>
        <div id="cmb-b-check" hidden>
          <div class="wa-line wa-char"><select id="cmb-b-char-select" aria-label="Характеристика второго теста">${charOptions(actor, charKey)}</select><b id="cmb-b-char-num"></b></div>
          ${difficultyLine("cmb-b-difficulty")}
          <div id="cmb-b-lines"></div>
          ${extraRow("cmb-b-modifier", MODIFIER, numberInput("cmb-b-modifier", 0))}
          ${addButton("cmb-b-add", "cmb-b-menu")}
          <div class="wa-sum"><span>Порог второго</span><b id="cmb-b-total"></b></div>
        </div>`;
}

const extendedBody = ({ label, goal }) => `
        <div class="wa-fields">${valueField("extended-label", "Что делаем", label, { text: true, size: "long" })}${valueField("extended-goal", "Нужно Успехов", goal || "", { size: "brief" })}</div>
        <div class="wa-got"><span id="extended-progress"></span><i id="extended-bar"></i><button type="button" class="wa-quiet" id="extended-reset">Начать заново</button></div>`;

const DICE = [
  ["normal", "Обычный бросок", "Один бросок d100."],
  ["advantage", "Преимущество", "Два броска, остаётся лучший."],
  ["disadvantage", "Помеха", "Два броска, остаётся худший."],
  ["ask", "Выбрать самому", "Два броска, какой оставить, решаете вы."]
];

const KINDS = [
  ["opposed", "Встречный", "сравнить с соперником"],
  ["combined", "Комбинированный", "два Порога, берётся меньший"],
  ["extended", "Расширенный", "копить Успехи за несколько бросков"]
];

/** @param {object} v готовые значения окна, см. test-window.mjs::showTestWindow */
export function buildTestContent(v) {
  const { actor, kinds, infamy } = v, wide = kinds.size > 0;
  const kindItems = KINDS.filter(([kind]) => !v.answering || kind !== "opposed").map(([kind, name, note]) =>
    menuItem({ key: `k:${kind}`, attrs: `id="kind-${kind}" data-close`, name, note, checked: kinds.has(kind) }));
  const own = ownMenuItems(v.own, v.witch);
  const fixes = [manualItem("skill-modifier", v.presetModifier),
    ...(infamy ? [menuItem({ key: "x:infamy-boost", attrs: 'data-first="1"', name: "Очки Бесчестия", num: `+${INFAMY_BOOST_STEP}`,
      note: infamy.ban || (infamy.counts.length > 1 ? "за каждое, до броска" : "Очков не осталось"), disabled: !!infamy.ban || infamy.counts.length < 2 })] : [])];

  return `
  <div class="wh-atk wh-test${wide ? " is-wide" : ""}">
    <div class="wa-left"${wide ? "" : " hidden"}>
      ${kindBlock("opposed", "Встречный тест", kinds.has("opposed"), opposedBody(v))}
      ${kindBlock("combined", "Комбинированный: второй тест", kinds.has("combined"), combinedBody(v))}
      ${kindBlock("extended", "Расширенный тест", kinds.has("extended"), extendedBody(v.extended))}
    </div>
    <div class="wa-check">
      ${v.patient ? `<p class="wa-note">За <b>${esc(v.patient.name)}</b>, бросаете листом <b>${esc(actor.name)}</b>.</p>` : ""}
      ${v.answering ? `<p class="wa-note">Против <b>${esc(v.answering.initiatorName)}</b>${v.answering.initiatorLabel ? `: ${esc(v.answering.initiatorLabel)}` : ""}.</p>` : ""}
      <div class="wa-line wa-char">${v.hideCharSelect ? `<span>${esc(v.baseLabel)}</span>`
        : `<select id="skill-char-select" aria-label="Характеристика теста">${charOptions(actor, v.charKey)}</select>`}<b id="test-char-num"></b></div>
      ${difficultyLine("test-difficulty")}
      ${v.factions ? factionLine(v.factions) : ""}${v.senses ? senseLine() : ""}
      <div id="test-lines"></div>
      ${extraRow("skill-modifier", MODIFIER, numberInput("skill-modifier", v.presetModifier))}
      ${infamy ? extraRow("infamy-boost", "Очки Бесчестия", `<select id="infamy-boost" name="infamyBoost">${infamy.counts.map((n, i) =>
        `<option value="${n}"${i ? "" : ' data-text=""'}>${n}</option>`).join("")}</select><b id="infamy-boost-num" class="st-plus"></b>`, infamy.notes.join(" ")) : ""}
      ${addButton("test-add", "test-menu")}
      <div class="wa-foot">
        <div class="wa-sum"><span>Порог<small id="test-sum-note" hidden></small></span><b id="test-total"></b></div>
        <select id="test-reroll" aria-label="Переброс" hidden></select>
        <div class="wa-act"><select id="test-dice" aria-label="Кубик">${DICE.map(([value, label, text]) =>
          `<option class="dice-mode-opt" value="${value}"${value === v.dice ? " selected" : ""} data-text="${text}">${label}</option>`).join("")}</select></div>
        <p class="wa-tip" id="test-tip" hidden></p>
        ${v.hindrances.map(text => `<p class="wa-tip">${esc(text)}</p>`).join("")}
      </div>
    </div>
    <div class="wa-menu" id="test-menu" hidden>${own.length > 4 ? find : ""}
      <div id="test-own">${ownMenu(v.own, v.witch)}</div>
      ${menuGroup("Поправки", fixes)}
      <section id="test-helpers"></section>
      ${menuGroup("Особый тест", kindItems)}
    </div>
    <div class="wa-menu" id="cmb-b-menu" hidden>
      <div id="cmb-b-own"></div>
      ${menuGroup("Поправки", [manualItem("cmb-b-modifier", 0)])}
      <section id="cmb-b-helpers"></section>
    </div>
  </div>`;
}
