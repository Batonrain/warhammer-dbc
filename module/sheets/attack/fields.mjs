// module/sheets/attack/fields.mjs
// Кирпичики окна атаки: поле-список, варианты с числом и подсказкой, галочка-ярлык.
// Чистые строки: ни актора, ни формы здесь нет.

import { esc } from "../../helpers/utils.mjs";
import { tipAttrs } from "../../helpers/mod-text.mjs";
import { stanceSummary } from "../../rules/stance-summary.mjs";

/** 10 → «+10», −5 → «−5», 0 → «±0». */
export const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");

export const plain = html => String(html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** «Collimator Sight/Коллиматорный Прицел» → русская половина имени. */
export const ruName = item => String(item?.name ?? "").split("/").pop().trim();

/** Поле-список: подпись, <select> и число выбранного варианта справа (его ставит окно). */
export const field = (id, caption, options, { size = "", attrs = "", title = "", hidden = false } = {}) => `
    <label class="wa-field${size ? ` wa-${size}` : ""}"${title ? ` title="${esc(title)}"` : ""}${hidden ? " hidden" : ""}>
      <span class="wa-cap">${caption}</span>
      <span class="wa-dd"><select id="${id}"${attrs ? ` ${attrs}` : ""}>${options}</select><b class="wa-num"></b></span>
    </label>`;

/** Вариант списка. tip — см. helpers/mod-text.mjs::tipAttrs, num — число варианта. */
export function option({ value, label, selected = false, disabled = false, num = null, tip = {}, attrs = "" }) {
  return `<option value="${esc(value)}"${attrs ? ` ${attrs}` : ""}${disabled ? " disabled" : ""}${selected ? " selected" : ""}`
    + `${tipAttrs({ num: num === null ? "" : signed(num), ...tip })}>${esc(label)}</option>`;
}

/**
 * Варианты Приёма, Базы, Стойки, Хвата, Длины, Профиля. Недоступные в список не
 * попадают. Исключение — уже выбранный: без него список показал бы чужой вариант.
 */
export function optionsHtml(options, currentKey, tipOf = () => ({}), keyField = "key") {
  return options.filter(o => o.allowed || o[keyField] === currentKey).map(o => {
    const { num = null, ...tip } = o.allowed ? tipOf(o[keyField]) : { text: o.reason };
    return option({ value: o[keyField], label: o.label, selected: o[keyField] === currentKey, disabled: !o.allowed, num, tip });
  }).join("");
}

const marks = list => list.map(x => `${x.name} ${x.num}`.trim()).join("; ");
/** Слагаемые броска → «Натиск Берсерка +10; Щупальце +20» по сторонам. */
export const partMarks = parts => ({
  plus:  marks(parts.filter(p => p.value > 0).map(p => ({ name: p.label, num: signed(p.value) }))),
  minus: marks(parts.filter(p => p.value < 0).map(p => ({ name: p.label, num: signed(p.value) })))
});

/** Из чего сложилось число варианта. Одно слагаемое с именем самого варианта ничего не объясняет. */
export const whyParts = (name, parts) => (parts.some(p => p.label !== name) ? partMarks(parts) : {});

/** Плюсы и минусы Приёма, Базы или Стойки помимо числа к WS: оно стоит в строке само. */
export function effectsOf(def) {
  const { plus, minus } = stanceSummary(def);
  const rest = side => side.filter(x => x.name !== "WS");
  return { plus: rest(plus), minus: rest(minus) };
}
export function effectTip(def, text, extraParts = []) {
  const { plus, minus } = effectsOf(def), more = partMarks(extraParts);
  return {
    plus:  [more.plus, marks(plus)].filter(Boolean).join("; "),
    minus: [more.minus, marks(minus)].filter(Boolean).join("; "),
    text:  def.summary?.full ? "" : text
  };
}

/** Строка под полями: чьё правило и что оно меняет. "" — менять нечего. */
export function effectLine(def) {
  const { plus, minus } = effectsOf(def);
  const side = (list, cls) => list.map(x => `<span class="${cls}">${esc(`${x.name} ${x.num}`.trim())}</span>`);
  const all = [...side(plus, "st-plus"), ...side(minus, "st-minus")];
  return all.length ? `<li>${esc(def.label)}: ${all.join(", ")}</li>` : "";
}

/** «Имя (пояснение)» → пара: на ярлыке стоит имя, пояснение видно, когда он включён. */
export function splitNote(text) {
  const at = text.search(/ \(|: /);
  if (at < 0) return [text, ""];
  const note = text.slice(at).replace(/^:? ?/, "");
  return [text.slice(0, at), /^\([^()]*\)$/.test(note) ? note.slice(1, -1) : note];
}

/** Галочка-ярлык. attrs — id, класс и данные поля; name уходит строкой в чек, num — его число. */
export const chip = ({ attrs, name, num = "", note = "", title = "", checked = false, disabled = false }) => `
    <label class="wa-chip"${title ? ` title="${esc(title)}"` : ""}>
      <input type="checkbox" ${attrs} data-name="${esc(name)}"${checked ? " checked" : ""}${disabled ? " disabled" : ""}/>
      <span>${esc(name)}</span>${num ? `<b class="${num.startsWith("+") ? "st-plus" : "st-minus"}">${num}</b>` : ""}${note ? `<small>${esc(note)}</small>` : ""}
    </label>`;
