// test/support/attack-window.mjs
// Чтение окна атаки в тестах: что стоит в списках, в меню условий и в чеке.
// Настоящего DOM в стенде нет, поэтому всё читается из строки разметки.

import { captured, fakeForm } from "./foundry-stub.mjs";

const html = () => captured.dialog?.content ?? "";
const quote = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Весь список целиком; "" — такого поля в окне нет. */
export const atkField = id => html().match(new RegExp(`<select id="${quote(id)}"[\\s\\S]*?</select>`))?.[0] ?? "";

/** Вариант списка: открывающий тег с подписью; "" — варианта нет. */
export const atkOption = (id, value) =>
  atkField(id).match(new RegExp(`<option value="${quote(value)}"[^>]*>[^<]*`))?.[0] ?? "";

/** Вариант так, как его читает игрок: «подпись число | плюсы | минусы | эффект | пояснение». */
export function atkChoice(id, value) {
  const tag = atkOption(id, value);
  if (!tag) return "";
  const data = key => tag.match(new RegExp(` data-${key}="([^"]*)"`))?.[1] ?? "";
  return [`${tag.slice(tag.indexOf(">") + 1)} ${data("num")}`.trim(), data("plus"), data("minus"), data("effect"), data("text")]
    .filter(Boolean).join(" | ");
}

/** Галочка окна (ярлык или пункт меню) по началу имени: её <input>; "" — такой нет. */
export const atkBox = name => html().match(new RegExp(`<input[^>]*data-name="${quote(name)}[^>]*>`))?.[0] ?? "";

/** Условие боя по имени — пункт меню или полоса дальности: число, пометка, заперто ли, отмечено ли. null — такого нет. */
export function atkMod(name) {
  const m = html().match(new RegExp(`<(?:input|option)[^>]*data-name="${quote(name)}"[^>]*>(?:\\s*<span>[^<]*(?:<small>([^<]*)</small>)?)?`));
  if (!m) return null;
  const tag = m[0].slice(0, m[0].indexOf(">") + 1);
  return {
    value: Number(tag.match(/data-value="(-?\d+)"/)?.[1] ?? NaN), note: m[1] ?? null,
    autofail: tag.includes('data-autofail="true"'), disabled: / disabled/.test(tag), checked: / (checked|selected)/.test(tag)
  };
}

/** Чек живого окна: пересчитать с заданными полями и прочитать порог построчно. */
export function atkReceipt(fields = {}, checks = {}) {
  const classList = { add() {}, remove() {}, toggle() {} };
  const total = { textContent: "", className: "", style: {}, classList };
  const lines = { innerHTML: "" };
  captured.rerender(fakeForm({
    "#atk-char": "bs", "#atk-modifier": "0", "#atk-aim": "", ...fields,
    "#atk-total-display": total, "#atk-threshold-breakdown": lines
  }, checks));
  const text = lines.innerHTML.replace(/<button[\s\S]*?<\/button>/g, "").replace(/<\/div>/g, "\n").replace(/<[^>]+>/g, "").trim();
  return { html: lines.innerHTML, text, total: String(total.textContent) };
}
