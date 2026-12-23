// module/helpers/mod-text.mjs
// Раскраска модификаторов в тексте: «+3 F» зелёным, «−3 W» красным. Порча и
// Безумие с плюсом считаются штрафом.
//
// Годится там, где числа относятся к самому персонажу: строки характеристик,
// Стремления, Родные миры, Предсказания. В длинных особенностях Миров-Кораблей,
// Банд, Кабалов и Масок минус часто стоит у врага («противники получают −10»)
// или означает скидку («−500 опыта»): их текст показывают без раскраски.

import { esc } from "./utils.mjs";

// FEL, WP, PER и прочие — так подписи пишет сам выданный предмет-мир.
const CHAR  = "(?:WS|BS|Inf(?:\\.b)?|INF|Int|INT|Ins|Cor|Ag|AG|In|FEL|WP|PER|[STAIPWF])(?![A-Za-zА-Яа-яё])";
const CHARS = `${CHAR}(?:(?:, | или | и |/)${CHAR})*`;
const NUM   = "\\d+(?:[dкk]\\d+)?";
const MODS  = new RegExp([
  `[+−–-]?${NUM} очк[а-яё]* (?:Порчи|Безумия)`,
  `(?<![A-Za-zА-Яа-яё.(])${CHARS} [+−–-]${NUM}`,
  `(?<![\\dA-Za-zА-Яа-яё]|не получают бонус )[+−–-]${NUM}(?: (?:${CHARS}|Ран[а-яё]*))?`
].join("|"), "g");

/** Текст → HTML: бонусы в .st-plus, штрафы в .st-minus, остальное как есть. */
export function modsHtml(text) {
  const src = String(text ?? "");
  let html = "", at = 0;
  for (const m of src.matchAll(MODS)) {
    if (/[+−–-]0\b/.test(m[0])) continue;
    const bad = /[−–-]\d/.test(m[0]) !== /Cor|Ins|Порчи|Безумия/.test(m[0]);
    html += `${esc(src.slice(at, m.index))}<b class="st-${bad ? "minus" : "plus"}">${esc(m[0])}</b>`;
    at = m.index + m[0].length;
  }
  return html + esc(src.slice(at));
}

/**
 * Подсказка варианта <option> для карточки выбора (sheets/option-popup.mjs):
 *   num    — число варианта, стоит справа в строке списка;
 *   plus, minus — что вариант даёт и чем за это платят (sheets/attack: Приём, База, Стойка);
 *   mods   — строка характеристик, раскрашивается;
 *   effect — текст, где знаки относятся к персонажу, раскрашивается;
 *   text   — текст без раскраски.
 */
export function tipAttrs({ num, plus, minus, mods, effect, text } = {}) {
  return Object.entries({ num, plus, minus, mods, effect, text })
    .map(([key, value]) => [key, String(value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()])
    .filter(([, value]) => value)
    .map(([key, value]) => ` data-${key}="${esc(value)}"`).join("");
}
