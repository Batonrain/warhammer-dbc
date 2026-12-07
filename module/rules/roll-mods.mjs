// module/rules/roll-mods.mjs
//
// Галочки от реестра правил — третий источник модификаторов рядом с
// Особенностями Происхождения и предметными rollMods. Правила приходят через
// конвейер теста (module/rules/resolve-test.mjs, фазы 1–3): здесь только показ.
//
// Формат записи тот же, {value, label, halvePenalty}, поэтому дальше диалог
// складывает все три вида галочек одинаково. Разметку читают и диалог броска
// навыка (на листе), и диалог атаки — поэтому она живёт отдельно от обоих.

import { resolveTest } from "./resolve-test.mjs";
import { esc } from "../helpers/utils.mjs";
import { parseOnceLimit } from "./once-limit.mjs";
import { isThrottleReady } from "./cooldown.mjs";

/** Знак перед числом модификатора: «+10», «−10», пустая строка у нуля. */
const sgn = v => (v > 0 ? `+${v}` : (v < 0 ? `${v}` : ""));

/** Сумма автоматических модификаторов — то, что прибавляется к Порогу само. */
export function autoModsTotal(autoMods) {
  return (autoMods ?? []).reduce((sum, m) => sum + (Number(m.value) || 0), 0);
}

/**
 * Модификаторы теста для мест БЕЗ диалога с галочками — кнопок в карточке чата
 * и Реакций (Уклонение, Парирование, Страх, Захват, Паника). Спрашивать игрока
 * там негде: карточка уже отправлена, кнопка одна, и «поставьте галочку, если
 * считаете уместным» превратилось бы во второй диалог поверх боя.
 *
 * Поэтому здесь автоматические и «галочные» модификаторы складываются в одно
 * число, а игрок видит подписи в карточке результата — тот же неопросный
 * приём, каким уже сделано Карабканье (combat/movement-actions.mjs).
 *
 * @returns {{list: object[], total: number, parts: string[]}} parts — готовые
 *   строки для перечня модификаторов в карточке.
 */
export function collectTestMods(actor, context) {
  const { mods, autoMods } = resolveTest({ actor, ...context });
  // askOnly («есть ли путь к побегу» и т.п. — видно только за столом): без
  // диалога не складывается, спросить некого — считаем, что условия нет, а
  // ГМ накинет штраф сам, если оно есть.
  const list = [...autoMods, ...mods.filter(m => !m.askOnly)];
  return {
    list,
    total: list.reduce((sum, m) => sum + (Number(m.value) || 0), 0),
    parts: list.map(m => `${m.label} ${sgn(m.value)}`)
  };
}

/**
 * Только АВТОМАТИЧЕСКИЕ модификаторы — для мест, у которых свой диалог с
 * галочками правил уже есть (тест Страха, психотест). Там галочки приезжают
 * отдельным числом из формы, и общий collectTestMods сложил бы отмеченную
 * галочку второй раз — задвоение, которое видно только за столом.
 *
 * Разница с collectTestMods ровно в этом: тот для мест БЕЗ диалога.
 */
export function autoTestMods(actor, context) {
  const list = resolveTest({ actor, ...context }).autoMods;
  return {
    list,
    total: autoModsTotal(list),
    parts: list.map(m => `${m.label} ${sgn(m.value)}`)
  };
}

/**
 * Ситуативные штрафы состояния тела и снаряжения (wdbc-n17t) — строчный
 * список без галочек: игрок их не выбирает, они действуют, пока действует
 * само состояние. Раньше эти пять слагаемых просто молча уменьшали Порог, и
 * увидеть их можно было только в карточке после броска.
 *
 * Отдельный блок, а не строка в «Правилах»: там галочки, и поставить рядом
 * невыбираемую строку значило бы предложить игроку выбор, которого нет.
 */
export function ruleAutoModsHtml(actor, context, resolved = null) {
  const autoMods = (resolved ?? resolveTest({ actor, ...context })).autoMods ?? [];
  if (!autoMods.length) return { html: "", autoMods, total: 0 };
  const rows = autoMods.map(m =>
    `<div class="rule-auto-mod"><span>${m.label}</span><b>${sgn(m.value)}</b></div>`).join("");
  return {
    autoMods,
    total: autoModsTotal(autoMods),
    html: `<div class="atk-dlg-modifiers rule-auto-mods">
      <div class="atk-mods-title">Состояние (учтено в Пороге)</div>
      <div class="atk-mods-list">${rows}</div></div>`
  };
}

/**
 * Отмечена ли в диалоге галочка «автоуспех» (эффект autoSuccess, 19.11.2026).
 * `mods` — список resolveTest(...).mods того же теста, `checkedRuleIds` — id
 * отмеченных галочек правил (.rule-mod:checked → data-rule-id).
 */
export function autoSuccessChecked(mods = [], checkedRuleIds = []) {
  const checked = new Set(checkedRuleIds);
  return mods.some(m => m?.autoSuccess && checked.has(m.ruleId));
}

/** Отмеченные галочки «автопровал» (эффект autoFail с ask, 06.12.2026) — для исхода теста. */
export function autoFailChecked(mods = [], checkedRuleIds = []) {
  const checked = new Set(checkedRuleIds);
  return mods.filter(m => m?.autoFail && checked.has(m.ruleId)).map(m => ({ ruleId: m.ruleId, label: m.label, degrees: 1 }));
}

/**
 * Множитель Успехов по отмеченным галочкам (эффект successMul, 20.11.2026).
 * Несколько отмеченных множителей не перемножаются — берётся наибольший:
 * книга даёт «утраивает» и «удваивает» на разные случаи, а не стопкой.
 * @returns {number} 1 — ничего не отмечено
 */
export function successMulChecked(mods = [], checkedRuleIds = []) {
  const checked = new Set(checkedRuleIds);
  return mods.reduce((m, x) => (x?.successMul && checked.has(x.ruleId)) ? Math.max(m, x.successMul) : m, 1);
}

/**
 * Надбавка Успехов по отмеченным галочкам (эффект successAdd, 29.11.2026).
 * Несколько отмеченных — складываются (разные источники «+N Успехов»).
 * @returns {{add: number, marks: string[]}} marks — метки актора после успеха
 */
export function successAddChecked(mods = [], checkedRuleIds = []) {
  const checked = new Set(checkedRuleIds);
  const on = mods.filter(x => x?.successAdd && checked.has(x.ruleId));
  return { add: on.reduce((s, x) => s + x.successAdd, 0), marks: on.map(x => x.markFlag).filter(Boolean) };
}

export function ruleRollModsHtml(actor, context, resolved = null) {
  // resolved — уже посчитанный resolveTest: избавляет вызывающего от
  // повторного обхода правил актора (attack-dialog зовёт трижды за диалог).
  const { mods } = resolved ?? resolveTest({ actor, ...context });
  if (!mods.length) return { html: "", mods };
  const rows = mods.map((m, i) => {
    const sign = m.value > 0 ? `+${m.value}` : (m.value < 0 ? `${m.value}` : "");
    // data-rule-id (wdbc-1rno.35): все прочие потребители этой разметки
    // складывают галочки в одно число ДО броска и не спрашивают, какая
    // именно сработала — Наследие Излишеств первым потребовало узнать это
    // ПОСЛЕ броска (каскад W+0/Порча только если риск реально был взят).
    // ruleId уже лежит в каждой записи mods (resolve-test.mjs::rollModsFromRules),
    // здесь только проброшен в разметку.
    return `<label class="attack-mod-check rule-roll-mod">
      <input type="checkbox" class="rule-mod" data-idx="${i}" data-value="${m.value || 0}"
             data-rule-id="${esc(m.ruleId || "")}"
             ${m.setChar ? `data-set-char="${esc(m.setChar)}"` : ""}
             ${m.halvePenalty ? 'data-halve="1"' : ""}${m.preChecked ? " checked" : ""}/>
      <span>${m.label}${sign ? ` <b>(${sign})</b>` : ""}${m.autoSuccess ? " <b>(автоуспех)</b>" : ""}${m.autoFail ? " <b>(автопровал)</b>" : ""}${m.successMul ? ` <b>(Успехи ×${m.successMul})</b>` : ""}${m.successAdd ? ` <b>(+${m.successAdd} Успеха при Успехе)</b>` : ""}</span></label>`;
  }).join("");
  return {
    mods,
    html: `<div class="atk-dlg-modifiers rule-mods">
      <div class="atk-mods-title">Правила</div>
      <div class="atk-mods-list">${rows}</div></div>`
  };
}

/**
 * Перебросы, доступные на этом тесте: Локусы Герольдов и всё, что книга даёт
 * тем же оборотом («раз в Раунд перебросить любой тест A»).
 *
 * Радиокнопки, а не галочки: два переброса на один бросок не складываются —
 * игрок выбирает, каким воспользоваться. «Без переброса» стоит по умолчанию,
 * потому что переброс почти всегда расходуемый: раз в Раунд, за Очко Бесчестия.
 *
 * Переброс с ограничением «раз в Раунд» (effect.limit, wdbc-erp61) показывается,
 * только пока ограничитель разрешает: он знает, потрачен ли переброс актора
 * (rules/cooldown.mjs) и не одолжит ли его кто-то ещё (Охотники на Ангелов —
 * combat/angel-hunters.mjs). Остальные перебросы без limit по-прежнему не
 * считаются: учёт Раундов за столом, как и прежде.
 */
export const rerollLimiters = new Map();

/** Ограничитель переброса: (actor) → null — недоступен, иначе { uuid, name } источника переброса. */
export function registerRerollLimiter(key, fn) { rerollLimiters.set(key, fn); }

/**
 * Свои добровольные перебросы, которые можно потратить прямо сейчас: без
 * навязанных (who:"target"/"opponent") и без исчерпанных ограничителем.
 * Общая часть окна броска и кнопок переброса на карточке Избегания
 * (rules/defence-reroll.mjs) — «доступен ли переброс» обязано значить одно и то же.
 */
export function selfRerollsOffered(actor, rerolls = []) {
  // Только ДОБРОВОЛЬНЫЕ свои перебросы. Навязанные цели (who:"target") бросает
  // она сама, у себя; навязанные МНЕ противником (who:"opponent" — Уравнитель)
  // применяются без спроса в sheets/attack/dialog.mjs и предлагать их
  // наказуемому галочкой нельзя — он её просто не поставит.
  const out = [];
  for (const r of rerolls || []) {
    if (r.who !== "self") continue;
    // Общий счётчик записи Конструктора: «раз в Раунд», «раз за сцену» и т.п.
    const once = parseOnceLimit(r.limit);
    if (once) {
      if (isThrottleReady(actor, once.key, once.unit)) out.push({ ...r, source: { uuid: actor?.uuid ?? "", name: actor?.name ?? "", borrowed: false } });
      continue;
    }
    const limiter = r.limit ? rerollLimiters.get(r.limit) : null;
    if (!limiter) { out.push(r); continue; }
    const source = limiter(actor);
    if (!source) continue;
    out.push({ ...r, source,
      label: source.borrowed ? `${r.label} — переброс стаи: ${source.name}` : r.label });
  }
  return out;
}

export function ruleRerollsHtml(actor, context, resolved = null) {
  const rerolls = selfRerollsOffered(actor, (resolved ?? resolveTest({ actor, ...context })).rerolls);
  if (!rerolls.length) return { html: "", rerolls };
  const rows = rerolls.map((r, i) => `
    <label class="attack-mod-check rule-reroll">
      <input type="radio" name="rule-reroll" class="rule-reroll-opt" data-idx="${i}"
             data-mode="${r.mode}" data-rolls="${r.rolls}"
             ${r.limit ? `data-limit="${esc(r.limit)}" data-source-uuid="${esc(r.source?.uuid || "")}"` : ""}/>
      <span>${r.label} <b>(${r.mode === "reverse" ? "обратить цифры" : `${r.mode === "keepWorst" ? "худший" : "лучший"} из ${r.rolls}`})</b></span>
    </label>`).join("");
  return {
    rerolls,
    html: `<div class="atk-dlg-modifiers rule-rerolls">
      <div class="atk-mods-title">Перебросы</div>
      <div class="atk-mods-list">
        <label class="attack-mod-check rule-reroll">
          <input type="radio" name="rule-reroll" class="rule-reroll-opt" data-idx="-1" checked/>
          <span>без переброса</span>
        </label>${rows}</div></div>`
  };
}
