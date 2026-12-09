// module/apps/psy-variant-choice.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОКНО «ВЫБОР ВАРИАНТА ПСИХОСИЛЫ» (макет Псайканы, вариант А, Сергей 30.11).
//  Общее: заголовок, список {key,label,hint}, лимит. Плашка «Манифестация
//  успешна: N Успехов → можно выбрать …», счётчик «Выбрано X / L»; лимит 1 —
//  кружки, больше — галочки, при наборе лимита остальные гаснут.
//  «Применить» — выбранные ключи; «Отмена» — null (сила проявлена без эффекта,
//  выбрать можно позже кнопкой на листе).
//  Первый потребитель — Клеточный Контроль (openCellularChoice).
// ════════════════════════════════════════════════════════════════════════════

import { variantInputType, variantPlate, variantDisabled, cellularVariantOptions } from "../rules/psy-variant.mjs";
import { cellularChoiceLimit, CELLULAR_FLAG } from "../rules/cellular-control.mjs";
import { setCellularChoice } from "../combat/cellular-control.mjs";
import {
  PSY_VARIANT_FLAG, psyVariantKind, psyVariantSpec, visibleSections, disabledOptions,
  pointsSpent, validatePsyVariant, psyVariantSummary
} from "../rules/psy-variant-specs.mjs";

import { esc } from "../helpers/utils.mjs";

/**
 * @param {{title:string, deg:number, options:{key:string,label:string,hint?:string}[], limit:number, selected?:string[]}} p
 * @returns {Promise<string[]|null>}
 */
export async function promptPsyVariant({ title, deg, options, limit, selected = [] }) {
  const type = variantInputType(limit);
  const keys = options.map(o => o.key);
  const pre = new Set(selected.filter(k => keys.includes(k)).slice(0, limit));
  const rows = options.map(o => `
    <label class="psy-variant-opt" data-key="${esc(o.key)}">
      <input type="${type}" name="variant" value="${esc(o.key)}" ${pre.has(o.key) ? "checked" : ""}/>
      <span class="psy-variant-text"><span class="psy-variant-label">${esc(o.label)}</span>
      ${o.hint ? `<span class="psy-variant-hint">${esc(o.hint)}</span>` : ""}</span>
    </label>`).join("");
  const content = `<div class="psy-variant-dialog">
    <div class="psy-variant-plate">${esc(variantPlate(deg, limit))}</div>
    <div class="psy-variant-counter">Выбрано <b class="psy-variant-n">0</b> / ${limit}</div>
    <div class="psy-variant-list">${rows}</div></div>`;

  const picked = form => [...form.querySelectorAll('input[name="variant"]:checked')].map(i => i.value);
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ["wh-psy-variant-window"],
    content,
    buttons: [
      { action: "apply", label: "Применить", default: true, callback: (_ev, button) => picked(button.form) },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    render: (ev, dialog) => {
      const form = (dialog?.element ?? ev?.target?.element)?.querySelector?.("form");
      if (!form) return;
      const apply = form.querySelector('button[data-action="apply"]') ?? dialog?.element?.querySelector?.('button[data-action="apply"]');
      const upd = () => {
        const sel = picked(form);
        const off = variantDisabled(keys, sel, limit);
        for (const lab of form.querySelectorAll(".psy-variant-opt")) {
          const dis = off.has(lab.dataset.key);
          lab.classList.toggle("is-off", dis);
          lab.querySelector("input").disabled = dis;
        }
        const n = form.querySelector(".psy-variant-n");
        if (n) n.textContent = String(sel.length);
        if (apply) apply.disabled = sel.length === 0;
      };
      form.addEventListener("change", upd); upd();
    },
    rejectClose: false
  });
  return Array.isArray(res) ? res : null;
}

/** Окно Клеточного Контроля: выбор записывается на силу (setCellularChoice, Код). */
export async function openCellularChoice(power, deg) {
  if (!power) return null;
  const d = Number(deg ?? power.system?.sustainedDegree) || 1;
  const limit = cellularChoiceLimit(d);
  const cur = power.flags?.["warhammer-dbc"]?.[CELLULAR_FLAG];
  const keys = await promptPsyVariant({
    title: `${power.name} — выбор эффекта`,
    deg: d, limit, options: cellularVariantOptions(), selected: Array.isArray(cur) ? cur : []
  });
  if (!keys) return null;
  return setCellularChoice(power, keys, d);
}

// ── Окна с разделами: Био-Пушка, Лепка Плоти, Живой Панцирь, Мантия,
//    Веретено Судьбы (6-core, макет UI 04.12). Разделы и проверка —
//    rules/psy-variant-specs.mjs; выбор пишется флагом на силу, Код применяет
//    его по событию wdbcPsyVariantChosen.

/** Прочитать выбор из формы окна. */
function readSpecPicks(form, spec) {
  const picks = {};
  for (const s of spec.sections) {
    if (s.kind === "radio") picks[s.id] = form.querySelector(`input[name="pv-${s.id}"]:checked`)?.value ?? "";
    else if (s.kind === "check") picks[s.id] = [...form.querySelectorAll(`input[name="pv-${s.id}"]:checked`)].map(i => i.value);
    else if (s.kind === "select") picks[s.id] = form.querySelector(`select[name="pv-${s.id}"]`)?.value ?? "";
    else if (s.kind === "points") picks[s.id] = Object.fromEntries([...form.querySelectorAll(`[data-pv-points="${s.id}"]`)]
      .map(el => [el.dataset.key, Number(el.dataset.value) || 0]));
  }
  return picks;
}

function specSectionHtml(s, saved) {
  const v = saved?.[s.id];
  const has = k => (Array.isArray(v) ? v.includes(k) : v === k);
  let body;
  if (s.kind === "points") {
    body = s.options.map(o => `<div class="pv-points-row"><span class="pv-points-label">${esc(o.label)}</span>
      <button type="button" class="pv-step" data-step="-1" data-sec="${esc(s.id)}" data-key="${esc(o.key)}">−</button>
      <b class="pv-points-val" data-pv-points="${esc(s.id)}" data-key="${esc(o.key)}" data-value="${Number(v?.[o.key]) || 0}">${Number(v?.[o.key]) || 0}</b>
      <button type="button" class="pv-step" data-step="1" data-sec="${esc(s.id)}" data-key="${esc(o.key)}">+</button></div>`).join("");
    body = `<div class="psy-variant-counter">Потрачено <b class="pv-spent" data-sec="${esc(s.id)}">0</b> / ${s.budget}</div>${body}`;
  } else if (s.kind === "select") {
    body = `<select name="pv-${esc(s.id)}">${s.options.map(o => `<option value="${esc(o.key)}" ${has(o.key) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
  } else {
    const type = s.kind === "radio" ? "radio" : "checkbox";
    body = `<div class="psy-variant-list ${s.options.length > 4 && !s.options.some(o => o.hint) ? "pv-cols" : ""}">${s.options.map(o => `
      <label class="psy-variant-opt" data-sec="${esc(s.id)}" data-key="${esc(o.key)}">
        <input type="${type}" name="pv-${esc(s.id)}" value="${esc(o.key)}" ${has(o.key) ? "checked" : ""}/>
        <span class="psy-variant-text"><span class="psy-variant-label">${esc(o.label)}</span>
        ${o.hint ? `<span class="psy-variant-hint">${esc(o.hint)}</span>` : ""}</span>
      </label>`).join("")}</div>`;
  }
  return `<div class="pv-section" data-sec="${esc(s.id)}"><div class="pv-section-h">${esc(s.label)}</div>${body}</div>`;
}

/**
 * Окно варианта по спецификации. Возвращает picks или null (отмена / «Позже»).
 * @param {{kind:string, spec:object, saved?:object}} p
 */
export async function promptPsyVariantSpec({ kind, spec, saved = {} }) {
  const content = `<div class="psy-variant-dialog pv-spec" data-kind="${esc(kind)}">
    <div class="psy-variant-plate">${esc(spec.plate)}</div>
    ${spec.sections.map(s => specSectionHtml(s, saved)).join("")}
    <div class="pv-preview"></div>
    ${spec.note ? `<div class="psy-variant-hint pv-note">${esc(spec.note)}</div>` : ""}
    <div class="pv-why"></div></div>`;
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: spec.title },
    classes: ["wh-psy-variant-window"],
    content,
    buttons: [
      { action: "apply", label: "Принять", default: true, callback: (_ev, button) => readSpecPicks(button.form, spec) },
      { action: "later", label: "Позже", callback: () => null }
    ],
    render: (ev, dialog) => {
      const root = dialog?.element ?? ev?.target?.element;
      const form = root?.querySelector?.("form");
      if (!form) return;
      const apply = root.querySelector('button[data-action="apply"]');
      const upd = () => {
        const picks = readSpecPicks(form, spec);
        const shown = new Set(visibleSections(spec, picks).map(s => s.id));
        const off = disabledOptions(kind, spec, picks);
        for (const sec of form.querySelectorAll(".pv-section")) sec.hidden = !shown.has(sec.dataset.sec);
        for (const lab of form.querySelectorAll(".psy-variant-opt[data-sec]")) {
          const dis = !!off[lab.dataset.sec]?.has(lab.dataset.key);
          lab.classList.toggle("is-off", dis);
          const inp = lab.querySelector("input");
          inp.disabled = dis;
          if (dis && inp.checked) inp.checked = false;
        }
        for (const s of spec.sections.filter(x => x.kind === "points")) {
          const el = form.querySelector(`.pv-spent[data-sec="${s.id}"]`);
          if (el) el.textContent = String(pointsSpent(picks[s.id]));
        }
        const fixed = readSpecPicks(form, spec);
        const v = validatePsyVariant(kind, spec, fixed);
        const why = form.querySelector(".pv-why");
        if (why) why.textContent = v.ok ? "" : v.reason;
        const prev = form.querySelector(".pv-preview");
        if (prev) prev.textContent = v.ok ? `Итог: ${psyVariantSummary(kind, fixed, spec.ctx)}` : "";
        if (apply) apply.disabled = !v.ok;
      };
      form.addEventListener("change", upd);
      form.addEventListener("click", e => {
        const b = e.target?.closest?.(".pv-step");
        if (!b) return;
        e.preventDefault();
        const val = form.querySelector(`[data-pv-points="${b.dataset.sec}"][data-key="${b.dataset.key}"]`);
        const s = spec.sections.find(x => x.id === b.dataset.sec);
        const cur = Number(val.dataset.value) || 0;
        const spent = pointsSpent(readSpecPicks(form, spec)[b.dataset.sec]);
        const next = Number(b.dataset.step) > 0 ? (spent < s.budget ? cur + 1 : cur) : Math.max(0, cur - 1);
        val.dataset.value = String(next); val.textContent = String(next);
        upd();
      });
      upd();
    },
    rejectClose: false
  });
  return res && typeof res === "object" ? res : null;
}

/**
 * Открыть окно варианта у психосилы и записать выбор.
 * Код зовёт после успешной манифестации: openPsyVariantSpec(power, {deg, pr}).
 * Флаг flags.warhammer-dbc.psyVariantChoice = {kind, picks, deg, pr};
 * событие Hooks.callAll("wdbcPsyVariantChosen", {actor, power, kind, picks, deg, pr}).
 */
export async function openPsyVariantSpec(power, { deg, pr } = {}) {
  const kind = psyVariantKind(power);
  if (!kind) return null;
  const actor = power.parent ?? power.actor ?? null;
  const saved = power.flags?.["warhammer-dbc"]?.[PSY_VARIANT_FLAG];
  const d = Number(deg ?? saved?.deg ?? power.system?.sustainedDegree) || 1;
  const p = Number(pr ?? saved?.pr ?? actor?.system?.psyker?.rating) || 0;
  const spec = psyVariantSpec(kind, { pr: p, deg: d });
  spec.ctx = { pr: p };
  const picks = await promptPsyVariantSpec({ kind, spec, saved: saved?.kind === kind ? saved.picks : {} });
  if (!picks) return null;
  const data = { kind, picks, deg: d, pr: p };
  await power.setFlag("warhammer-dbc", PSY_VARIANT_FLAG, data);
  Hooks.callAll("wdbcPsyVariantChosen", { actor, power, ...data });
  return data;
}

// Кнопка «выбрать/сменить» в строке силы на листе (tab-psy.hbs, .psy-variant-pick):
// делегированный клик — обработчик листа психосил не трогаем.
if (globalThis.document && globalThis.Hooks) {
  document.addEventListener("click", async ev => {
    const btn = ev.target?.closest?.(".psy-variant-pick");
    if (!btn) return;
    ev.preventDefault();
    const power = await fromUuid(btn.dataset.powerUuid);
    if (!power?.isOwner) return;
    if (btn.dataset.kind === "spec") await openPsyVariantSpec(power);
    else await openCellularChoice(power, power.system?.sustainedDegree);
  });
}
