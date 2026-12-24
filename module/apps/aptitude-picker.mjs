// module/apps/aptitude-picker.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Окно «Склонности»: одно на лист (режим развития) и на Мастер создания.
//  Отмечают набор, видят, что подешевеет и сколько опыта вернётся, сохраняют.
//  До «Сохранить» актор не меняется.
//
//  Окно само цен не считает. Опыт — aptitudeRefund (тот же проход, что пересчёт
//  листа), категории — charAdvanceCat / skillAdvanceCat / resolveTalentCat, поэтому
//  режим цены, своя привязка, раса и культура легиона учтены так же, как на листе.
// ════════════════════════════════════════════════════════════════════════════

import { APT_CHAR_KEYS, APT_OTHER_KEYS, APT_PICK } from "./creation.mjs";
import { APTITUDES } from "../constants/characteristics.mjs";
import { APTITUDES_TOTAL, CHAR_APTITUDES, charAptitudeSet, fixedTalentCost, resolveTalentCat } from "../constants/advancement.mjs";
import { TALENT_LIB_PACKS } from "../constants/library-packs.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../constants/skills.mjs";
import { esc } from "../helpers/utils.mjs";
import { charAdvanceCat, skillAdvanceCat } from "../rules/advance-category.mjs";
import { objectAptitudes } from "../rules/aptitude-binding.mjs";
import { followsOutcast, outcastAptitude } from "../rules/outcast-aptitude.mjs";
import { withRulesCache } from "../rules/collect.mjs";
import { talentCategory } from "../sheets/item-picker.mjs";
import { aptitudeRefund, aptitudesOf, setAptitudes } from "../sheets/tabs/advance.mjs";

const groups = () => [
  { label: "Характеристики", keys: APT_CHAR_KEYS,  want: APT_PICK.char },
  { label: "Специализации",  keys: APT_OTHER_KEYS, want: APT_PICK.other }
];
const allKeys = () => [...APT_CHAR_KEYS, ...APT_OTHER_KEYS];

/** «Рукопашная», а не «Рукопашная (WS)». */
export const aptitudeName = key => (APTITUDES[key] ?? key).replace(/ \(.+\)$/, "");
/** Набор в порядке книги, без повторов и «Общей» (она есть у всех). */
export const orderAptitudes = list => allKeys().filter(k => new Set(list).has(k));

/** Подпись набора для кнопки, открывающей окно: { count, total, names }. */
export function aptitudeLine(list) {
  const keys = orderAptitudes(list);
  return { count: keys.length, total: APTITUDES_TOTAL, names: keys.map(aptitudeName).join(", ") };
}

/** Отметить или снять. strict (Мастер) не даёт выбрать в группе больше положенного. */
export function toggleAptitude(list, key, { strict = false } = {}) {
  if (list.includes(key)) return orderAptitudes(list.filter(k => k !== key));
  const { keys, want } = groups().find(g => g.keys.includes(key));
  const full = keys.filter(k => list.includes(k)).length >= want;
  return strict && full ? [...list] : orderAptitudes([...list, key]);
}

/**
 * Какую Склонность дал Путь Изгоя после нажатия на key: сняли её — никакую,
 * добавили на Пути лишнюю сверх восьми — эту.
 */
export function outcastPick(actor, draft, key, current) {
  if (draft.includes(current)) return current;
  return followsOutcast(actor.system.paths) && draft.length > APTITUDES_TOTAL && draft.includes(key) ? key : "";
}

// ── Что меняет цену ─────────────────────────────────────────────────────────

const GENERAL = charAptitudeSet([]);
/** Категория объекта при наборе: важно лишь, сколько его Склонностей совпало. */
const catAt = (o, set) => o.cats[Math.min(2, o.apts.filter(k => set.has(k)).length)];

/**
 * Всё, чья цена у этого персонажа зависит от Склонностей: { name, self, talent,
 * apts, cats }. cats — категории при нуле, одном и двух совпадениях: правила
 * спрашиваются один раз при открытии, а не на каждое нажатие. Остальное (Ремесло,
 * фиксированная цена, раса, легион) отсеяно: у него категория не меняется.
 */
export function pricedByAptitudes(actor, talents = []) {
  const entry = (extra, list, cat) => {
    const apts = [...new Set(list.filter(Boolean))];
    return { ...extra, apts, cats: [0, 1, 2].map(n => cat(new Set(apts.slice(0, n)))) };
  };
  const skill = (key, def, ctx) => entry({ name: def.label }, objectAptitudes(actor, "skill", key, [def.char, def.apt2]),
    set => skillAdvanceCat(actor, def, ctx, set));
  return withRulesCache(() => [
    ...Object.entries(CHAR_APTITUDES).map(([key, apts]) => entry({ name: aptitudeName(key), self: key },
      objectAptitudes(actor, "char", key, apts), set => charAdvanceCat(actor, key, set))),
    ...Object.entries(SKILLS_DEF).map(([key, def]) => skill(key, def, { skillKey: key })),
    ...Object.entries(GROUP_SKILLS_DEF).map(([key, def]) => skill(key, def, { group: key })),
    ...talents
      .filter(t => fixedTalentCost(t.name) === null && !talentCategory(actor, t.name))
      .map(t => entry({ talent: true }, t.system.aptitudes || [],
        set => resolveTalentCat(t.name, t.system.aptitudes || [], set, actor, { specialization: t.system.specialization })))
  ].filter(o => catAt(o, GENERAL) !== o.cats[Math.min(2, o.apts.length)]));
}

export const tally = list => ({ names: list.filter(o => !o.talent).map(o => o.name), talents: list.filter(o => o.talent).length });

/** Что удешевляет Склонность: { names, talents }. Саму себя Характеристика не называет. */
export const aptitudeCovers = (key, priced) => tally(priced.filter(o => o.self !== key && o.apts.includes(key)));

export const RANK = { enemy: 0, neutral: 1, ally: 2 };

/** Что подешевеет (up) и подорожает (down) при смене набора. */
export function aptitudeDiff(priced, from, to) {
  const a = charAptitudeSet(from), b = charAptitudeSet(to);
  const step = o => RANK[catAt(o, b)] - RANK[catAt(o, a)];
  return { up: tally(priced.filter(o => step(o) > 0)), down: tally(priced.filter(o => step(o) < 0)) };
}

// ── Окно ────────────────────────────────────────────────────────────────────

const plural = (n, one, few, many) => {
  const d = n % 10, h = n % 100;
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
};
const talentsText = n => plural(n, "Талант", "Таланта", "Талантов");

function coversText({ names, talents }) {
  const more = names.length > 3 ? ` и ещё ${names.length - 3}` : "";
  return [names.length ? names.slice(0, 3).join(", ") + more : "", talents ? talentsText(talents) : ""].filter(Boolean).join(" · ");
}
const diffText = ({ names, talents }) => [names.join(", "), talents ? talentsText(talents) : ""].filter(Boolean).join(" и ");

function columnHtml({ label, keys, want }, draft, covers, strict) {
  const on = keys.filter(k => draft.includes(k)).length;
  const rows = keys.map(k => {
    const picked = draft.includes(k), locked = strict && !picked && on >= want;
    const title = locked ? `Уже выбрано ${want}, сначала снимите одну` : diffText(covers[k]);
    return `<button type="button" class="apt-row" data-key="${k}" aria-pressed="${picked}" ${locked ? "disabled" : ""} title="${esc(title)}">
      <span class="apt-box"></span><strong>${esc(aptitudeName(k))}</strong><small>${esc(coversText(covers[k]))}</small></button>`;
  }).join("");
  const state = on === want ? "full" : on > want ? "over" : "";
  return `<div class="apt-col"><h3>${label}<span class="${state}">${on} из ${want}</span></h3>${rows}</div>`;
}

/** Опыт после смены; пусто, если ещё ни за что не платили. */
export function moneyHtml(actor, refund) {
  const xp = actor.system.experience ?? {}, spent = Number(xp.spent) || 0;
  return !spent ? "" : `<dl class="apt-money">
      <dt>Потрачено</dt><dd>${spent - refund}</dd>
      <dt>Свободно</dt><dd class="big">${(Number(xp.current) || 0) + refund}</dd>
      ${refund ? `<dt>${refund > 0 ? "Вернётся" : "Доплата"}</dt><dd class="${refund > 0 ? "up" : "down"}">${Math.abs(refund)}</dd>` : ""}
    </dl>`;
}

/** «Подешевеет» и «Подорожает»; пусто, если цены те же. */
export function changesHtml({ up, down }) {
  const part = (cls, head, d) => (d.names.length || d.talents) ? `<section class="apt-diff ${cls}"><h4>${head}</h4><p>${esc(diffText(d))}</p></section>` : "";
  return part("up", "Подешевеет", up) + part("down", "Подорожает", down);
}

/** Какую из отмеченных Склонностей дал Путь Изгоя; пусто, если персонаж на нём не был. */
function outcastHtml(actor, { draft, outcastKey }) {
  const had = outcastAptitude(actor);
  if (!had && !followsOutcast(actor.system.paths)) return "";
  const options = ["", ...draft].map(k =>
    `<option value="${k}" ${k === outcastKey ? "selected" : ""}>${k ? esc(aptitudeName(k)) : "не отмечена"}</option>`).join("");
  const left = had && !outcastKey && !draft.includes(had)
    ? `<p class="apt-hint">Склонность Пути Изгоя уходит. Купленное останется по старой цене, дороже станет только новое.</p>` : "";
  return `<label class="apt-outcast"><span>Дал Путь Изгоя</span><select name="outcast">${options}</select></label>${left}`;
}

/** Правая колонка: опыт (если за что-то уже платили), итог смены, подсказка. */
function summaryHtml(actor, { picked, draft, priced, strict, outcastKey }) {
  const same = draft.join() === picked.join();
  const money = strict ? "" : moneyHtml(actor, same ? 0 : aptitudeRefund(actor, draft, outcastKey));
  const changes = changesHtml(aptitudeDiff(priced, picked, draft));
  const extra = !strict && draft.length - (outcastKey ? 1 : 0) > APTITUDES_TOTAL
    ? `<p class="apt-over">Выбрано ${draft.length}. По книге Склонностей ${APTITUDES_TOTAL}, девятую даёт раса или Путь.</p>` : "";
  const hint = strict ? "Две совпавшие Склонности дают дружественную цену, одна нейтральную, ни одной враждебную."
    : "По книге после создания персонажа меняют одну Склонность за историю.";
  return `${money}${changes || `<p class="apt-hint">Отметьте Склонность слева, и здесь появится, что подешевеет.</p>`}${strict ? "" : outcastHtml(actor, { draft, outcastKey })}${extra}<p class="apt-hint">${hint}</p>`;
}

/** Таланты библиотек: только поля, от которых зависит цена. */
export async function libraryTalents() {
  const packs = TALENT_LIB_PACKS.map(id => game.packs.get(id)).filter(Boolean);
  const lists = await Promise.all(packs.map(async pack => {
    const index = await pack.getIndex({ fields: ["system.aptitudes", "system.specialization"] });
    return index.map(e => ({ name: e.name, system: e.system ?? {} }));
  }));
  return lists.flat();
}

/** Открытые окна по ключу: второе нажатие поднимает уже открытое. */
const opened = new Map();

/** Показать окно, если такого ещё нет. show(shown) отдаёт окно в shown, когда оно нарисовано. */
export async function singleWindow(key, show) {
  if (opened.has(key)) { opened.get(key)?.bringToFront(); return null; }
  opened.set(key, null);
  try { return await show(dialog => opened.set(key, dialog)); }
  finally { opened.delete(key); }
}

/**
 * Открыть окно. strict — Мастер создания: ровно 4 + 4 и без опыта (в Мастере его
 * ещё не тратили). Возвращает { list, outcastKey } — набор и какую Склонность дал
 * Путь Изгоя — или null, если окно закрыли.
 */
export const openAptitudePicker = (actor, options) => singleWindow(`apt:${actor.id}`, shown => showAptitudePicker(actor, options, shown));

async function showAptitudePicker(actor, { picked: start, strict = false }, shown) {
  const picked = orderAptitudes(start);
  let draft = picked, outcastKey = outcastAptitude(actor);
  const priced = pricedByAptitudes(actor, await libraryTalents());
  const covers = Object.fromEntries(allKeys().map(k => [k, aptitudeCovers(k, priced)]));
  const body = () => `${groups().map(g => columnHtml(g, draft, covers, strict)).join("")}
    <div class="apt-sum" aria-live="polite">${summaryHtml(actor, { picked, draft, priced, strict, outcastKey })}</div>`;
  const canSave = () => strict
    ? groups().every(g => g.keys.filter(k => draft.includes(k)).length === g.want)
    : draft.join() !== picked.join() || outcastKey !== outcastAptitude(actor);

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Склонности: ${actor.name}`, resizable: true },
    classes: ["warhammer-dbc", "wh-holo", "wh-apt-picker"],
    position: { width: Math.min(940, window.innerWidth - 40) },
    content: `<div class="apt-body">${body()}</div>`,
    buttons: [
      { action: "save", label: strict ? "Выбрать" : "Сохранить", default: true, callback: () => ({ list: draft, outcastKey }) },
      { action: "cancel", label: "Отменить" }
    ],
    rejectClose: false,
    render: (_event, dialog) => {
      shown(dialog);
      const root = dialog.element, box = root.querySelector(".apt-body");
      const sync = () => { root.querySelector('button[data-action="save"]').disabled = !canSave(); };
      box.addEventListener("click", ev => {
        const key = ev.target.closest(".apt-row")?.dataset.key;
        if (!key) return;
        draft = toggleAptitude(draft, key, { strict });
        outcastKey = outcastPick(actor, draft, key, outcastKey);
        box.innerHTML = body();
        box.querySelector(`[data-key="${key}"]`).focus({ preventScroll: true });
        sync();
      });
      box.addEventListener("change", ev => {
        if (ev.target.name !== "outcast") return;
        outcastKey = ev.target.value;
        box.innerHTML = body();
        box.querySelector('[name="outcast"]').focus({ preventScroll: true });
        sync();
      });
      sync();
    }
  });
  // «Отменить» возвращает имя кнопки, крестик null.
  return result?.list ? result : null;
}

/** Лист: выбрать набор и сразу пересчитать цены купленного (стр. 24). */
export async function editAptitudes(actor) {
  const next = await openAptitudePicker(actor, { picked: aptitudesOf(actor) });
  if (next) await setAptitudes(actor, next.list, next.outcastKey);
}
