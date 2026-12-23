// module/sheets/option-popup.mjs
// Свой список вместо системного у <select>, чьи варианты несут подсказку
// (data-num, data-plus, data-mods и другие, см. helpers/mod-text.mjs::tipAttrs).
// Число варианта стоит справа в строке, рядом со списком карточка варианта под
// курсором: бонусы зелёным, штрафы красным. Сам <select> остаётся на месте, выбор приходит ему обычным change.
//
// Список лежит в верхнем слое (popover), поэтому окно листа его не обрезает.

import { modsHtml } from "../helpers/mod-text.mjs";
import { esc } from "../helpers/utils.mjs";

const TIPPED = ["num", "plus", "minus", "mods", "effect", "text"].map(key => `option[data-${key}]`).join(", ");
const tone = num => (num.startsWith("+") ? ' class="st-plus"' : num.startsWith("−") ? ' class="st-minus"' : "");
const side = (text, cls) => (text ? `<p>${text.split("; ").map(x => `<b class="${cls}">${esc(x)}</b>`).join("<br>")}</p>` : "");
const CARD_WIDTH = 330, LIST_HEIGHT = 440;
const wired = new WeakSet();
let current = null;   // { select, close }

/** Слушать списки окна. Корень переживает перерисовку, поэтому вешается один раз. */
export function activateOptionPopups(root) {
  if (!root || wired.has(root)) return;
  wired.add(root);
  const tipped = ev => {
    const select = ev.target.closest?.("select");
    return select?.querySelector(TIPPED) && !select.matches(":disabled") ? select : null;
  };
  root.addEventListener("mousedown", ev => {
    const select = ev.button === 0 && tipped(ev);
    if (!select) return;
    ev.preventDefault();
    if (current?.select === select) current.close(); else openPopup(select, root);
  });
  root.addEventListener("keydown", ev => {
    if (!["Enter", " ", "ArrowDown", "ArrowUp", "F4"].includes(ev.key)) return;
    const select = tipped(ev);
    if (!select) return;
    ev.preventDefault();
    ev.stopPropagation();
    openPopup(select, root);
  });
}

function cardHtml(option) {
  const { plus, minus, mods, effect, text } = option.dataset;
  if (!plus && !minus && !mods && !effect && !text) return "";
  return `<strong>${esc(option.text)}</strong>` + side(plus, "st-plus") + side(minus, "st-minus")
    + (mods ? `<p class="opt-mods">${modsHtml(mods)}</p>` : "")
    + (effect ? `<p>${modsHtml(effect)}</p>` : "")
    + (text ? `<p>${esc(text)}</p>` : "");
}

function listHtml(options) {
  let group = null;
  return options.map((o, i) => {
    const head = o.parentElement.label ?? "";
    const title = head && head !== group ? `<h4>${esc(head)}</h4>` : "";
    group = head;
    return `${title}<div role="option" id="opt-pop-${i}" data-i="${i}" aria-selected="${o.selected}"${o.disabled ? ' aria-disabled="true"' : ""}>${esc(o.text)}${
      o.dataset.num ? `<b${tone(o.dataset.num)}>${esc(o.dataset.num)}</b>` : ""}</div>`;
  }).join("");
}

function openPopup(select, root) {
  current?.close();
  const doc = select.ownerDocument, options = [...select.options];
  const pop = doc.createElement("div");
  pop.className = "opt-pop";
  pop.popover = "manual";
  pop.style.fontFamily = getComputedStyle(select).fontFamily;
  pop.innerHTML = `<div class="opt-list" role="listbox" tabindex="-1" aria-label="${esc(select.ariaLabel || "Варианты")}">${listHtml(options)}</div><div class="opt-card" hidden></div>`;
  const [list, card] = pop.children;
  const rows = [...list.querySelectorAll("[role=option]")];
  let active = -1, typed = "", typedAt = 0;

  const show = i => {
    if (i === active || !rows[i]) return;
    rows[active]?.classList.remove("active");
    rows[i].classList.add("active");
    active = i;
    list.setAttribute("aria-activedescendant", rows[i].id);
    card.innerHTML = cardHtml(options[i]);
    card.hidden = !card.innerHTML;
  };
  const reach = i => { show(i); rows[active].scrollIntoView({ block: "nearest" }); };

  const outside = ev => { if (!pop.contains(ev.target) && ev.target !== select) close(); };
  // Поле уехало вместе со страницей листа. Чужая прокрутка (чат) список не трогает.
  const scrolled = ev => { if (ev.target.contains(select)) close(); };
  const close = () => {
    if (current?.close !== close) return;
    current = null;
    doc.removeEventListener("pointerdown", outside, true);
    doc.removeEventListener("scroll", scrolled, true);
    const focused = pop.contains(doc.activeElement);
    pop.remove();
    if (focused) select.focus({ preventScroll: true });
  };
  const choose = i => {
    close();
    if (!select.isConnected || select.selectedIndex === i || options[i].disabled) return;
    select.selectedIndex = i;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  };

  // Фокус держит список: нажатие на карточку или полосу прокрутки его не уводит.
  pop.addEventListener("mousedown", ev => ev.preventDefault());
  pop.addEventListener("focusout", ev => { if (!pop.contains(ev.relatedTarget)) close(); });
  list.addEventListener("mousemove", ev => { const row = ev.target.closest("[role=option]"); if (row) show(Number(row.dataset.i)); });
  list.addEventListener("click", ev => { const row = ev.target.closest("[role=option]"); if (row) choose(Number(row.dataset.i)); });
  // Клавиши не уходят ядру: там стрелки двигают токен, а Esc закрывает лист.
  list.addEventListener("keydown", ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.stopPropagation();
    const now = Date.now();
    if (now - typedAt > 800) typed = "";
    const last = rows.length - 1;
    if (ev.key === "Escape") close();
    else if (ev.key === "Enter" || ev.key === "Tab" || (ev.key === " " && !typed)) choose(active);
    else if (ev.key === "ArrowDown") reach(Math.min(active + 1, last));
    else if (ev.key === "ArrowUp") reach(Math.max(active - 1, 0));
    else if (ev.key === "Home") reach(0);
    else if (ev.key === "End") reach(last);
    else if (ev.key.length === 1) {
      typed += ev.key.toLowerCase();
      typedAt = now;
      const hit = options.findIndex(o => o.text.toLowerCase().includes(typed));
      if (hit >= 0) reach(hit);
    } else return;
    ev.preventDefault();
  });

  root.append(pop);
  current = { select, close };
  place(pop, list, select.getBoundingClientRect(), doc.documentElement);
  pop.showPopover();
  doc.addEventListener("pointerdown", outside, true);
  doc.addEventListener("scroll", scrolled, true);
  list.focus({ preventScroll: true });
  reach(Math.max(select.selectedIndex, 0));
}

/** Список под полем (над ним, если снизу тесно), карточка справа или слева. */
function place(pop, list, field, { clientWidth: vw, clientHeight: vh }) {
  const width = Math.max(field.width, 240), below = vh - field.bottom, up = below < 280 && field.top > below;
  list.style.width = `${width}px`;
  pop.style.setProperty("--opt-h", `${Math.min(LIST_HEIGHT, (up ? field.top : below) - 12)}px`);
  pop.classList.toggle("up", up);
  pop.style[up ? "bottom" : "top"] = `${(up ? vh - field.top : field.bottom) + 2}px`;
  const flip = field.left + width + CARD_WIDTH > vw && field.left > CARD_WIDTH;
  pop.classList.toggle("flip", flip);
  if (flip) pop.style.right = `${vw - field.left - width}px`;
  else pop.style.left = `${Math.max(8, Math.min(field.left, vw - width - CARD_WIDTH - 8))}px`;
}
