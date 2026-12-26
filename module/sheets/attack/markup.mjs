// module/sheets/attack/markup.mjs
// ══════════════════════════════════════════════════════════════════════════
//  СБОРКА РАЗМЕТКИ ОКНА АТАКИ из готовых кусков (wdbc-uh56).
//
//  Второй односторонний шов функции showAttackDialog: сюда значения только
//  входят, наружу идёт одна строка разметки. Ничего не считает — все куски
//  собраны выше; здесь только порядок и обрамление.
//
//  Разрезать функцию поперёк нельзя (замер: 90–106 значений через границу в
//  середине), поэтому режется вдоль: расчёт остаётся в attack-dialog.mjs,
//  вёрстка уходит сюда, подключение окна — в attack/dialog.mjs.
// ══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { infamyBoostRowHtml } from "../../combat/infamy-boost.mjs";
import { hasDeathDance } from "../../combat/death-dance.mjs";
import { finalExecutionRowHtml } from "../../combat/final-execution.mjs";
import { esc } from "../../helpers/utils.mjs";
import { signed, plain, field, chip } from "./fields.mjs";
import { extraRow, numberInput, menuItem, menuGroup } from "./receipt.mjs";

const successes = n => `${n} ${n === 1 ? "Успех" : n < 5 ? "Успеха" : "Успехов"}`;

/** Характеристика теста: первая строка чека. */
function charOptions({ actor, charKey, charSwapWhy, isMelee }) {
  return Object.entries(CHARACTERISTICS).map(([k, m]) => {
    // Список характеристик и так полный — ГМ волен бросить чем угодно.
    // Локус Мутации (стр. 28, 32) делает бросок по Воле вместо WS/S
    // законным, и это подписывается прямо в пункте: иначе игрок не
    // отличит разрешённую книгой подмену от самоуправства.
    const swap = (k === "wp" && charSwapWhy.length) ? `Вместо ${isMelee ? "WS" : "BS"}: ${charSwapWhy.join(", ")}` : "";
    return `<option value="${k}"${k === charKey ? " selected" : ""} data-num="${actor.system.characteristics[k]?.total ?? 0}" data-text="${esc(swap || m.label || "")}">${m.abbr}</option>`;
  }).join("");
}

/** Что даёт галочка правила, у которой нет числа. */
export const ruleNote = m => [m.autoSuccess ? "автоуспех" : "", m.autoFail ? "автопровал" : "", m.successMul ? `Успехи ×${m.successMul}` : "",
  m.successAdd ? `+${m.successAdd} Успеха при Успехе` : ""].filter(Boolean).join(", ");

/** Галочки от реестра правил: те же данные, что у rules/roll-mods.mjs::ruleRollModsHtml. */
const ruleChip = (m, i) => chip({
  attrs: `class="rule-mod" data-idx="${i}" data-value="${m.value || 0}" data-rule-id="${esc(m.ruleId || "")}"${
    m.setChar ? ` data-set-char="${esc(m.setChar)}"` : ""}${m.halvePenalty ? ' data-halve="1"' : ""}`,
  name: plain(m.label), num: m.value ? signed(m.value) : "", checked: !!m.preChecked, note: ruleNote(m)
});

/** Перебросы от правил: выбирается один, поэтому список, а не галочки. */
export const rerollOptions = rerolls => [
  '<option value="" class="rule-reroll-opt" data-idx="-1" selected>Без переброса</option>',
  ...rerolls.map((r, i) => `<option value="${i}" class="rule-reroll-opt" data-idx="${i}" data-mode="${r.mode}" data-rolls="${r.rolls}"${
    r.limit ? ` data-limit="${esc(r.limit)}" data-source-uuid="${esc(r.source?.uuid || "")}"` : ""}>${esc(plain(r.label))} (${
    r.mode === "reverse" ? "обратить цифры" : `${r.mode === "keepWorst" ? "худший" : "лучший"} из ${r.rolls}`})</option>`)
].join("");
const rerollField = rerolls => (rerolls.length ? field("atk-reroll", "Переброс", rerollOptions(rerolls), { size: "wide" }) : "");

const diceSelect = `<select id="atk-dice" aria-label="Кубик">${[["normal", "Обычный бросок"], ["advantage", "Преимущество"], ["disadvantage", "Помеха"]]
  .map(([value, label]) => `<option class="dice-mode-opt" value="${value}"${value === "normal" ? " selected" : ""}>${label}</option>`).join("")}</select>`;

/** @param {object} v готовые куски разметки и значения для подстановки */
export function buildAttackContent(v) {
  const { actor, kit, menu, isMelee, saddle } = v;
  const infamy = infamyBoostRowHtml(actor);

  const chips = [
    v.chipsHtml, v.talentsHtml, v.ruleMods.map(ruleChip).join(""),
    v.autoHitAvailable ? chip({ attrs: 'id="atk-autohit"', name: "Локус Неизбежности", note: "авто-попадание, 1 Успех, −10 до след. Хода" }) : "",
    v.hateAttackAvailable ? chip({ attrs: 'id="atk-hate"', name: "Атака Ненависти", note: `−1 Очко Бесчестия, авто-попадание (${successes(v.hateAttackSuccesses)})`,
      title: `Покровительство Кхорна: за Очко Бесчестия тест WS/BS засчитывается успешным с 1 Успехом${v.hateAttackSuccesses > 1 ? ` (Сфокусированный Гнев: по Ненавистной цели в рукопашной — Inf.b = ${v.hateAttackSuccesses})` : ""}. Только до броска.` }) : "",
    (isMelee && hasDeathDance(actor)) ? `
    <div class="wa-arm" id="atk-death-dance-row">
      <button type="button" id="atk-death-dance-btn" disabled>Смертельный Танец</button>
      <span id="atk-death-dance-status"></span>
    </div>` : "",
    finalExecutionRowHtml(actor, { isMelee })
  ].join("");

  const extras = [
    { id: "atk-modifier", name: "Доп. модификатор", on: v.presetModifier,
      row: extraRow("atk-modifier", "Доп. модификатор", numberInput("atk-modifier", v.presetModifier)) },
    { id: "atk-dmg-bonus", name: "Бонус урона", on: v.presetDmgBonus, note: "не к порогу",
      row: extraRow("atk-dmg-bonus", "Бонус урона", numberInput("atk-dmg-bonus", v.presetDmgBonus),
        "Ручной бонус к урону этой атаки — прибавляется к итоговому урону после броска, отдельно от порога теста") },
    { id: "atk-cover", name: "Укрытие", on: v.autoCoverMod,
      row: extraRow("atk-cover", "Укрытие", numberInput("atk-cover", v.autoCoverMod),
        "Авто по зоне Укрытия на линии огня (regions/cover.mjs) — всегда можно поправить руками") },
    saddle && { id: "atk-mount-ranged", name: "Штраф стрельбы с седла", on: saddle.value,
      row: extraRow("atk-mount-ranged", "Штраф стрельбы с седла", numberInput("atk-mount-ranged", saddle.value),
        `Авто по скорости скакуна/байка на панели «ВЕРХОМ» (0 при Гиро-Стабилизированном) — для Интегрированного Оружия (0) или турели Коляски (сниженный штраф) поправьте вручную${saddle.note ? ` · ${saddle.note}` : ""}`) },
    infamy && { id: "infamy-boost", name: "Очки Бесчестия", note: "+10 за каждое, до броска",
      row: `<div class="wa-line wa-extra" id="infamy-boost-row">${infamy}<button type="button" class="wa-off" data-off="x:infamy-boost" aria-label="Убрать: Очки Бесчестия" title="Убрать">✕</button></div>` }
  ].filter(Boolean);

  const special = [
    menuItem({ key: "allout", attrs: 'id="atk-allout"', name: "Атака всем телом", num: "+20", note: "теряет Уклонение" }),
    ...menu.special,
    // Перемены (Change, стр. 74 Книги Аэльдари)
    ...(v.changeRating ? [menuItem({ key: "soulless", attrs: 'id="atk-change-soulless"', name: "Цель бездушна/техника", note: `Перемены: +${v.changeRating} Pen, не к попаданию` })] : [])
  ];

  return `
  <div class="wh-atk">
    <div class="wa-left">
      <div class="wa-kit">
        <p>${kit.parts.join(" · ")}${kit.parts.length && kit.propsHtml ? " · " : ""}${kit.propsHtml}</p>
        ${kit.gearHtml ? `<p>Обвес: ${kit.gearHtml}</p>` : ""}
      </div>
      <div id="atk-badges">${v.warnsHtml}</div>${v.staticWarnsHtml}
      <div class="wa-fields">${v.fieldsHtml}${rerollField(v.rerolls)}</div>
      ${chips.trim() ? `<div class="wa-chips">${chips}</div>` : ""}
      ${v.wideBurst ? '<p class="wa-note" id="atk-wide-burst-note" hidden></p>' : ""}
      ${v.duplet ? `<p class="wa-note" id="atk-duplet-note">${v.duplet}</p>` : ""}
      <div id="atk-dual-note"></div>
      <ul class="wa-after" id="atk-gripnote">${v.effectsHtml}</ul>
    </div>
    <div class="wa-check">
      <div class="wa-line wa-char"><select id="atk-char" aria-label="Характеристика теста">${charOptions(v)}</select><b id="atk-char-num"></b></div>
      <div id="atk-threshold-breakdown"></div>
      ${extras.map(x => x.row).join("")}
      <button type="button" class="wa-add" id="atk-add" aria-expanded="false" aria-controls="atk-menu">Условие или поправка</button>
      <div class="wa-foot">
        <div class="wa-sum"><span>Порог</span><b id="atk-total-display">${v.charVal}</b></div>
        <div class="wa-act">${diceSelect}</div>
      </div>
    </div>
    <div class="wa-menu" id="atk-menu" hidden>
      <input class="wa-find" type="search" placeholder="Найти" aria-label="Найти условие" autocomplete="off"/>
      ${menuGroup("Поправки", extras.map(x => menuItem({ key: `x:${x.id}`, name: x.name, note: x.note, checked: !!x.on })))}
      ${menuGroup("Общие", menu.common)}
      ${menuGroup(isMelee ? "Рукопашные" : "Стрелковые", menu.specific)}
      ${menuGroup("Особые атаки", special)}
    </div>
  </div>`;
}
