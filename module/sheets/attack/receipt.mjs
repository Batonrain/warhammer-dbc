// module/sheets/attack/receipt.mjs
// Чек окна атаки: порог построчно, поправки и меню «Условие или поправка».
// Строки чистые, живая часть (activateReceipt) работает с формой окна.

import { esc } from "../../helpers/utils.mjs";
import { signed } from "./fields.mjs";

const sum = parts => parts.reduce((n, p) => n + (Number(p.value) || 0), 0);

/** Слагаемое поимённо. Имена не сходятся с числом — остаётся одна общая строка. */
export const named = (label, value, parts = []) =>
  (parts.length && parts.every(p => p.label) && sum(parts) === (Number(value) || 0)) ? parts : [{ label, value }];

/** Штраф и скидки к нему: скидка снимает штраф до нуля и дальше не идёт. */
export function withCuts(parts, cuts) {
  const out = [...parts];
  for (const c of cuts) {
    const value = Math.min(Number(c.value) || 0, Math.max(0, -sum(out)));
    if (value > 0) out.push({ label: c.label, value });
  }
  return out;
}

/**
 * Строки чека. value: число — со знаком и цветом, строка — слово вместо числа
 * («провал»), null — без числа. off — ключ галочки меню, которую снимает ✕.
 */
export function linesHtml(parts) {
  return parts.map(({ label, value, off }) => {
    const n = Number(value) || 0;
    const num = value === null ? "" : ` <b>${typeof value === "string" ? esc(value) : signed(n)}</b>`;
    const tone = n > 0 ? " st-plus" : (n < 0 || value === "провал") ? " st-minus" : "";
    return `<div class="wa-line${tone}"><span>${esc(label)}</span>${num}${off ? offButton(off, label) : ""}</div>`;
  }).join("");
}
export const offButton = (key, label) =>
  `<button type="button" class="wa-off" data-off="${esc(key)}" aria-label="Убрать: ${esc(label)}" title="Убрать">✕</button>`;

/** Строка поправки со своим полем: видна, пока в ней не ноль или её добавили из меню. */
export const extraRow = (id, caption, control, title = "") => `
    <div class="wa-line wa-extra" id="${id}-row"${title ? ` title="${esc(title)}"` : ""}>
      <label for="${id}">${caption}</label>${control}${offButton(`x:${id}`, caption)}
    </div>`;
export const numberInput = (id, value, attrs = "") =>
  `<input id="${id}" class="wa-val" type="number" value="${Number(value) || 0}"${attrs}/>`;

/** Пункт меню. attrs — id, класс и данные галочки, num — что она даёт. */
export const menuItem = ({ key, attrs = "", name, num = "", note = "", title = "", checked = false, disabled = false }) => {
  const tone = num.startsWith("+") ? " class=\"st-plus\"" : /^(−\d|провал)/.test(num) ? " class=\"st-minus\"" : "";
  return `<label class="wa-item"${title ? ` title="${esc(title)}"` : ""}>
      <input type="checkbox" ${attrs} data-mod="${esc(key)}" data-name="${esc(name)}"${checked ? " checked" : ""}${disabled ? " disabled" : ""}/>
      <span>${esc(name)}${note ? `<small>${esc(note)}</small>` : ""}</span>${num ? `<b${tone}>${esc(num)}</b>` : ""}</label>`;
};
export const menuGroup = (title, items) => (items.length ? `<section><h4>${title}</h4>${items.join("")}</section>` : "");

const EXTRA = "x:";
const extraKey = box => (box.dataset.mod.startsWith(EXTRA) ? box.dataset.mod.slice(EXTRA.length) : "");

/**
 * Отмеченное в меню, чего нет среди слагаемых порога: число у него своё — урон, свойство или провал.
 * Запертая галочка без исхода («Цель лежит») уже стоит в чеке строкой самой системы.
 */
export function menuNotes(form, parts) {
  const shown = new Set(parts.map(p => p.off).filter(Boolean));
  return [...form.querySelectorAll("#atk-menu input[data-mod]:checked")]
    .filter(box => !extraKey(box) && !shown.has(box.dataset.mod) && !(Number(box.dataset.value) || 0)
      && !(box.disabled && !box.dataset.autofail && !box.dataset.autosuccess))
    .map(box => ({
      label: box.dataset.name, off: box.disabled ? "" : box.dataset.mod,
      value: box.dataset.autofail ? "провал" : box.dataset.autosuccess ? "успех ×2" : null
    }));
}

/**
 * Меню и крестики чека. Галочка с data-first ставит в поле поправки это число,
 * с data-close закрывает меню: дальше отвечать не в нём. tall — наибольшая высота меню.
 * @returns {() => void} показать строки поправок, в которых не ноль или которые добавили из меню
 */
export function activateReceipt(form, { menuId = "atk-menu", addId = "atk-add", tall = 460 } = {}) {
  const menu = form.querySelector(`#${menuId}`), add = form.querySelector(`#${addId}`);
  if (!menu?.showPopover || !add) return () => {};
  const doc = form.ownerDocument, find = menu.querySelector(".wa-find");
  const extras = [...menu.querySelectorAll(`input[data-mod^="${EXTRA}"]`)]
    .map(box => ({ box, field: form.querySelector(`#${extraKey(box)}`), row: form.querySelector(`#${extraKey(box)}-row`) }))
    .filter(x => x.field && x.row);
  const sync = () => {
    for (const { box, field, row } of extras) {
      if (Number(field.value)) box.checked = true;
      row.hidden = !box.checked;
    }
  };

  menu.popover = "manual";
  menu.hidden = false;
  const outside = ev => { if (!menu.contains(ev.target) && !add.contains(ev.target)) close(); };
  const close = focus => {
    if (!menu.matches(":popover-open")) return;
    menu.hidePopover();
    add.setAttribute("aria-expanded", "false");
    doc.removeEventListener("pointerdown", outside, true);
    if (focus) add.focus({ preventScroll: true });
  };
  const filter = () => {
    if (!find) return;
    const words = find.value.trim().toLowerCase();
    for (const item of menu.querySelectorAll(".wa-item")) item.hidden = !item.textContent.toLowerCase().includes(words);
    for (const group of menu.querySelectorAll("section")) group.hidden = !!words && !group.querySelector(".wa-item:not([hidden])");
  };
  const open = () => {
    const button = add.getBoundingClientRect(), win = form.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
    // Слева от чека: порог виден, пока отмечаются условия. Не влезло — над кнопкой у края экрана.
    const width = 330, left = button.left - width - 18;
    Object.assign(menu.style, {
      width: `${width}px`, left: `${left > 8 ? left : Math.max(8, Math.min(button.left, vw - width - 8))}px`,
      maxHeight: `${Math.min(tall, vh - 20)}px`
    });
    if (find) find.value = "";
    filter();
    menu.showPopover();
    menu.style.top = `${Math.max(8, Math.min(win.top + 6, vh - menu.offsetHeight - 12))}px`;
    add.setAttribute("aria-expanded", "true");
    doc.addEventListener("pointerdown", outside, true);
    (find ?? menu.querySelector("input:enabled"))?.focus({ preventScroll: true });
  };
  add.addEventListener("click", () => (menu.matches(":popover-open") ? close(true) : open()));
  find?.addEventListener("input", ev => { ev.stopPropagation(); filter(); });
  menu.addEventListener("change", ev => { if (ev.target.checked && "close" in ev.target.dataset) close(true); });
  // Enter в меню иначе отправил бы форму, то есть бросил атаку; Esc закрыл бы окно.
  menu.addEventListener("keydown", ev => {
    if (ev.key === "Escape") close(true);
    else if (ev.key === "Enter") {
      // Из поиска Enter отмечает условие, когда оно осталось одно.
      const found = ev.target === find ? menu.querySelectorAll(".wa-item:not([hidden]) input:enabled") : [ev.target];
      if (found.length === 1 && found[0].type === "checkbox") found[0].click();
    }
    else return;
    ev.preventDefault();
    ev.stopPropagation();
  });
  // Поправка: галочка меню открывает строку с её исходным числом, снятая обнуляет.
  for (const { box, field, row } of extras) box.addEventListener("change", () => {
    field.value = box.checked ? (box.dataset.first ?? field.defaultValue ?? "0") : "0";
    row.hidden = !box.checked;
    if (!box.checked) return;
    close();
    field.focus();
  });
  form.addEventListener("click", ev => {
    const off = ev.target.closest?.(".wa-off");
    const box = off && menu.querySelector(`[data-mod="${CSS.escape(off.dataset.off)}"]`);
    if (!box) return;
    box.checked = false;
    box.dispatchEvent(new Event("change", { bubbles: true }));
    add.focus({ preventScroll: true });
  });
  sync();
  return sync;
}
