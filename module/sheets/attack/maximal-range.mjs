// module/sheets/attack/maximal-range.mjs
// ════════════════════════════════════════════════════════════════════════════
//  +10 Rng Максимального режима в живом окне атаки (Sahara maximal-blast-10-rng).
//
//  Окно открывается с галочкой «Максимальный режим» снятой: автоотметка полосы
//  дальности (Короткая/Боевая/…) посчитана от обычного Rng. Когда игрок
//  включает режим, дальность оружия растёт на 10 м (rules/maximal-mode.mjs), и
//  та же измеренная дистанция может попасть в другую полосу. Здесь окно
//  пересчитывает автоотметку и подсказку «Дистанции» вслед за галочкой.
//
//  Выбранную руками полосу не трогаем: переставляем её, только пока стоит та,
//  которую поставил сам расчёт.
// ════════════════════════════════════════════════════════════════════════════

import { rangeBandKey } from "../../rules/tactical-map.mjs";
import { MAXIMAL_RNG_BONUS } from "../../rules/maximal-mode.mjs";

const setHidden = (el, hidden) => {
  if (!el) return;
  el.hidden = hidden;
  if (el.style) el.style.display = hidden ? "none" : "";
};

/**
 * @param {HTMLElement} form окно атаки
 * @param {?{edgeM:number, gripRange:number}} range измеренная дистанция и Rng оружия (null — считать нечего)
 * @returns {(maximal:boolean) => void} вызывать при каждом пересчёте окна
 */
export function createMaximalRangeSync(form, range) {
  if (!range) return () => {};
  let shown = false;
  const bonus = on => (on ? MAXIMAL_RNG_BONUS : 0);
  return maximal => {
    maximal = !!maximal;
    if (maximal === shown) return;
    const oldKey = rangeBandKey(range.edgeM, range.gripRange + bonus(shown));
    const newKey = rangeBandKey(range.edgeM, range.gripRange + bonus(maximal));
    shown = maximal;

    setHidden(form.querySelector(".atk-range-normal"), maximal);
    setHidden(form.querySelector(".atk-range-maximal"), !maximal);
    setHidden(form.querySelector("#atk-out-of-range"), newKey !== "out");

    // «Короткая дистанция / в упор» Рассеивания и Мельты: авто-галочка «дистанция ≤ Rng/2» (attack-dialog.mjs).
    const short = form.querySelector("#atk-shortrange");
    if (short && !short.disabled) {
      const was = range.edgeM <= (range.gripRange + bonus(!maximal)) / 2;
      if (short.checked === was) short.checked = range.edgeM <= (range.gripRange + bonus(maximal)) / 2;
    }

    // Метры в названиях полос растут вместе с дальностью (data-far — название при +10 Rng).
    const select = form.querySelector("#atk-distance");
    if (!select?.options) return;
    for (const option of select.options) {
      if (!option.dataset.far) continue;
      option.dataset.near ??= option.text;
      option.text = maximal ? option.dataset.far : option.dataset.near;
    }
    const bandOf = key => ([...select.options].some(o => o.value === key) ? key : "");
    if (select.value === bandOf(oldKey)) select.value = bandOf(newKey);
  };
}
