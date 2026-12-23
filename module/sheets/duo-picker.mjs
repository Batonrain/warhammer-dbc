// module/sheets/duo-picker.mjs
// Окно «список слева, подробности справа»: строку выбирают, читают, что она
// даёт, и подтверждают кнопкой внизу. До кнопки актор не меняется. Так устроены
// выбор архетипа (archetype-picker.mjs) и элитного архетипа (elite-picker.mjs).

import { singleWindow } from "../apps/aptitude-picker.mjs";
import { esc } from "../helpers/utils.mjs";
import { searchKey } from "../rules/psy-schools.mjs";

const rowHtml = (r, picked) => `<button type="button" class="duo-row${r.img ? " thumb" : ""}" data-key="${esc(r.key)}" data-find-text="${esc(searchKey(r.find ?? r.name))}" aria-pressed="${r.key === picked}">
  ${r.img ? `<img src="${esc(r.img)}" alt="" loading="lazy">` : ""}<strong>${esc(r.name)}</strong>${r.side ? `<b>${esc(r.side)}</b>` : ""}${r.note ? `<small class="${r.tone ?? ""}">${esc(r.note)}</small>` : ""}</button>`;

/**
 * @param {string} id  ключ окна: второе нажатие поднимает уже открытое
 * @param {object} o
 * @param {string}   o.title
 * @param {() => Array<{key, name, side?, note?, tone?, img?, group?, find?}>} o.rows
 * @param {string}   o.picked   выбранная строка при открытии
 * @param {(key: string) => string} o.info    подробности (HTML)
 * @param {(key: string) => {label: string, disabled?: boolean}} o.save  кнопка подтверждения
 * @param {Array<{action, label}>} [o.extra]  ещё кнопки рядом с ней
 * @param {(action: string, key: string) => Promise} [o.act]  кнопки [data-act] внутри подробностей
 * @returns {Promise<{action: string, key: string, form: object}|null>} null, если окно закрыли
 */
export const duoPicker = (id, o) => singleWindow(id, shown => show(o, shown));

async function show({ title, rows, picked, info, save, extra = [], act }, shown) {
  let key = picked;
  const listHtml = () => {
    let group = "";
    return rows().map(r => {
      const head = r.group && r.group !== group ? `<h3>${esc(group = r.group)}</h3>` : "";
      return head + rowHtml(r, key);
    }).join("");
  };
  const answer = action => (_event, button) => ({
    action, key, form: Object.fromEntries([...button.form.querySelectorAll(".duo-info [name]")].map(el => [el.name, el.value.trim()]))
  });

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title, resizable: true },
    classes: ["warhammer-dbc", "wh-holo", "wh-apt-picker", "wh-duo-picker"],
    position: { width: Math.min(900, window.innerWidth - 40), height: Math.min(680, window.innerHeight - 60) },
    content: `<div class="duo-body"><div class="duo-side"><input type="search" class="duo-find" placeholder="Найти по названию" aria-label="Найти по названию">
      <div class="duo-list">${listHtml()}</div></div><div class="duo-info" aria-live="polite">${info(key)}</div></div>`,
    buttons: [
      { action: "save", label: save(key).label, default: true, callback: answer("save") },
      ...extra.map(b => ({ ...b, callback: answer(b.action) })),
      { action: "cancel", label: "Закрыть" }
    ],
    rejectClose: false,
    render: (_event, dialog) => {
      shown(dialog);
      const root = dialog.element, list = root.querySelector(".duo-list"), pane = root.querySelector(".duo-info");
      const find = root.querySelector(".duo-find"), button = root.querySelector('button[data-action="save"]');
      const sync = () => {
        const { label, disabled = false } = save(key), q = searchKey(find.value);
        button.querySelector("span").textContent = label;
        button.disabled = disabled;
        for (const row of list.querySelectorAll(".duo-row")) row.hidden = !!q && !!row.dataset.key && !row.dataset.findText.includes(q);
        for (const head of list.querySelectorAll("h3")) head.hidden = !!q;
      };
      const redraw = () => { list.innerHTML = listHtml(); pane.innerHTML = info(key); sync(); };
      list.addEventListener("click", ev => {
        const row = ev.target.closest(".duo-row");
        if (!row) return;
        key = row.dataset.key;
        for (const r of list.querySelectorAll(".duo-row")) r.setAttribute("aria-pressed", String(r === row));
        pane.innerHTML = info(key);
        pane.scrollTop = 0;
        sync();
      });
      pane.addEventListener("click", async ev => {
        const action = ev.target.closest("[data-act]")?.dataset.act;
        if (action) { await act(action, key); redraw(); }
      });
      find.addEventListener("input", sync);
      // Enter в поиске не должен покупать то, что выбрано.
      find.addEventListener("keydown", ev => { if (ev.key === "Enter") ev.preventDefault(); });
      sync();
    }
  });
  // «Закрыть» возвращает имя кнопки, крестик null.
  return result?.action ? result : null;
}

/** Таблица «подпись: значение» в подробностях; пустые строки пропускаются. Значение уже экранировано. */
export const infoRows = pairs => `<dl>${pairs.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
