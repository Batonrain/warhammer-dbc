// module/apps/patron-picker.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Окно «Покровитель»: бог и Стереотип, одно на лист (режим развития) и на
//  Мастер создания. Устроено как окно «Склонности» (aptitude-picker.mjs):
//  выбирают, видят, что подешевеет и сколько опыта вернётся, сохраняют.
//  До «Сохранить» актор не меняется.
//
//  Окно само цен не считает: опыт — patronRefund (тот же проход, что пересчёт
//  листа), категории — charAdvanceCat / skillAdvanceCat / resolveTalentCat.
//  Пересчёт после сохранения делает хук updateActor (hooks.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { RANK, aptitudeName, changesHtml, libraryTalents, moneyHtml, singleWindow, tally } from "./aptitude-picker.mjs";
import { promptStatAdd } from "./stat-log.mjs";
import { CHAR_APTITUDES, charAptitudeSet, fixedTalentCost, resolveTalentCat } from "../constants/advancement.mjs";
import { CHAOS_PATRONS, GOD_ATTENTION } from "../constants/chaos-patron.mjs";
import { charStereotypesFor, effectivePricingMode } from "../constants/patronage.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../constants/skills.mjs";
import { mainName } from "../helpers/bi-name.mjs";
import { esc } from "../helpers/utils.mjs";
import { charAdvanceCat, skillAdvanceCat } from "../rules/advance-category.mjs";
import { withRulesCache } from "../rules/collect.mjs";
import { ruleFlagSources, ruleFlags } from "../rules/flags.mjs";
import { PATRON_LOCK_PREFIX, lockedPatron } from "../rules/patron-lock.mjs";
import { talentCategory } from "../sheets/item-picker.mjs";
import { aptitudesOf, patronRefund, withPatron } from "../sheets/tabs/advance.mjs";

/** Подпись выбора для кнопки, открывающей окно: «Кхорн, Берсерк». */
export function patronLine({ god, stereotype }) {
  const st = charStereotypesFor(god).find(s => s.key === stereotype);
  return [CHAOS_PATRONS.find(p => p.key === god)?.label, st?.label].filter(Boolean).join(", ");
}

/** Стереотип принадлежит богу: с новым богом прежний снимается, с исходным возвращается его собственный. */
export const chooseGod = (pick, god, start) => god === pick.god ? pick : god === start.god ? { ...start } : { god, stereotype: "" };
export const chooseStereotype = (pick, key) => charStereotypesFor(pick.god).some(s => s.key === key) ? { ...pick, stereotype: key } : pick;

/** Стереотип ещё не выбран, а цена Характеристик без него не считается (стр. 24). */
export const needsStereotype = (mode, { god, stereotype }) => mode !== "aptitude" && charStereotypesFor(god).length > 0 && !stereotype;

/** Категории цен при таком боге: списки одного актора сравнимы по месту. */
export function patronPrices(actor, pick, { talents = [], aptitudes = aptitudesOf(actor), as = withPatron(actor, pick) } = {}) {
  const set = charAptitudeSet(aptitudes);
  return withRulesCache(() => [
    ...Object.keys(CHAR_APTITUDES).map(key => ({ name: aptitudeName(key), cat: charAdvanceCat(as, key, set) })),
    ...Object.entries(SKILLS_DEF).map(([key, def]) => ({ name: def.label, cat: skillAdvanceCat(as, def, { skillKey: key }, set) })),
    ...Object.entries(GROUP_SKILLS_DEF).map(([key, def]) => ({ name: def.label, cat: skillAdvanceCat(as, def, { group: key }, set) })),
    ...talents.map(t => ({ talent: true,
      cat: resolveTalentCat(t.name, t.system.aptitudes || [], set, as, { specialization: t.system.specialization }) }))
  ]);
}

/** Что подешевеет (up) и подорожает (down) между двумя списками patronPrices. */
export function patronDiff(from, to) {
  const step = i => RANK[to[i].cat] - RANK[from[i].cat];
  return { up: tally(to.filter((_, i) => step(i) > 0)), down: tally(to.filter((_, i) => step(i) < 0)) };
}

// ── Окно ────────────────────────────────────────────────────────────────────

function godsHtml(actor, { draft, strict, locked, lockText }) {
  const rows = CHAOS_PATRONS.map(p => {
    const off = !!locked && p.key !== locked;
    const about = GOD_ATTENTION[p.key] ? `Обращает внимание на ${GOD_ATTENTION[p.key]}` : "Балансирует вниманием нескольких Богов, чтобы ни один не завладел персонажем";
    const favor = Number(actor.system.patronFavor?.[p.key]) || 0;
    return `<div class="god-row" style="--pg:${p.color}">
      <button type="button" class="apt-row" data-god="${p.key}" aria-pressed="${p.key === draft.god}" ${off ? `disabled title="${esc(lockText)}"` : ""}>
        <span class="god-sigil" style="-webkit-mask-image:url('${p.sigil}');mask-image:url('${p.sigil}')"></span><strong>${p.label}</strong><small>${about}</small></button>
      ${strict ? "" : `<button type="button" class="god-favor" data-favor="${p.key}" title="Благосклонность: ${p.label}. Нажмите, чтобы прибавить или отнять с причиной, запишется сразу"><b>${favor}</b><i class="fas fa-plus"></i></button>`}
    </div>`;
  }).join("");
  return `<div class="apt-col"><h3>Бог${strict ? "" : `<span>Благосклонность</span>`}</h3>${rows}</div>`;
}

function stereotypesHtml(draft) {
  const list = charStereotypesFor(draft.god);
  const rows = list.map(s => `<button type="button" class="apt-row" data-stereotype="${s.key}" aria-pressed="${s.key === draft.stereotype}">
      <span class="apt-box"></span><strong>${s.label}</strong><small>дешевле ${aptitudeName(s.ally)} · дороже ${s.enemies.map(aptitudeName).join(", ")}</small></button>`).join("");
  const none = `<p class="apt-hint">${draft.god ? "У Неделимого Стереотипов нет, Характеристики идут по нейтральной цене." : "Сначала выберите бога."}</p>`;
  return `<div class="apt-col"><h3>Стереотип</h3>${rows || none}</div>`;
}

function summaryHtml(actor, { mode, start, draft, strict, at, lockText }) {
  const same = mode === "aptitude" || (draft.god === start.god && draft.stereotype === start.stereotype);
  const money = strict ? "" : moneyHtml(actor, same ? 0 : at(draft).refund);
  const changes = same ? "" : changesHtml(patronDiff(at(start).prices, at(draft).prices));
  const warn = [
    lockText && `<p class="apt-over">${esc(lockText)}</p>`,
    needsStereotype(mode, draft) && `<p class="apt-over">Выберите Стереотип: он задаёт цену Характеристик.</p>`
  ].filter(Boolean).join("");
  const price = mode === "aptitude"
    ? "Цены у этого персонажа идут по Склонностям, бог их не меняет."
    : "Со сменой Покровительства всё купленное пересчитывается по новым ценам.";
  return `${money}${warn}${changes}<p class="apt-hint">${price}</p>
    <p class="apt-hint">Бог влияет и на траты Очков Бесчестия, часть Психосил и Элитных Архетипов требует его Покровительства.</p>`;
}

/**
 * Открыть окно. strict — Мастер создания: без опыта и Благосклонности.
 * aptitudes — Склонности для Смешанной цены: в Мастере они ещё не на акторе.
 * Возвращает { god, stereotype } или null, если окно закрыли.
 */
export const openPatronPicker = (actor, options) => singleWindow(`patron:${actor.id}`, shown => showPatronPicker(actor, options, shown));

async function showPatronPicker(actor, { picked: start, strict = false, aptitudes }, shown) {
  let draft = { ...start };
  const mode = effectivePricingMode(actor);
  const locked = lockedPatron(ruleFlags(actor));
  const lockText = locked ? `Покровительство закреплено: ${ruleFlagSources(actor, PATRON_LOCK_PREFIX + locked).map(mainName).join(", ")}` : "";
  // Таланты с ценой из книги, от расы или легиона бог не двигает.
  const library = mode === "aptitude" ? [] : await libraryTalents();
  const talents = withRulesCache(() => library.filter(t => fixedTalentCost(t.name) === null && !talentCategory(actor, t.name, t.folder)));
  // Сбор правил дорогой (около 100 мс), поэтому цены и возврат считаются вместе и один раз на выбор.
  const known = new Map();
  const at = pick => {
    const key = `${pick.god}|${pick.stereotype}`;
    if (!known.has(key)) {
      const as = withPatron(actor, pick);
      known.set(key, withRulesCache(() => ({
        prices: patronPrices(actor, pick, { talents, aptitudes, as }), refund: strict ? 0 : patronRefund(actor, pick, as)
      })));
    }
    return known.get(key);
  };
  if (mode !== "aptitude") at(start);
  const body = () => `${godsHtml(actor, { draft, strict, locked, lockText })}${mode === "aptitude" ? "" : stereotypesHtml(draft)}
    <div class="apt-sum" aria-live="polite">${summaryHtml(actor, { mode, start, draft, strict, at, lockText })}</div>`;
  const canSave = () => !!draft.god && !needsStereotype(mode, draft)
    && (strict || draft.god !== start.god || draft.stereotype !== start.stereotype);

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Покровитель: ${actor.name}`, resizable: true },
    classes: ["warhammer-dbc", "wh-holo", "wh-apt-picker"],
    position: { width: Math.min(mode === "aptitude" ? 740 : 1000, window.innerWidth - 40) },
    content: `<div class="apt-body god-body${mode === "aptitude" ? " no-stereotype" : ""}">${body()}</div>`,
    buttons: [
      { action: "save", label: strict ? "Выбрать" : "Сохранить", default: true, callback: () => draft },
      { action: "cancel", label: "Отменить" }
    ],
    rejectClose: false,
    render: (_event, dialog) => {
      shown(dialog);
      const root = dialog.element, box = root.querySelector(".apt-body");
      const redraw = focus => {
        box.innerHTML = body();
        box.querySelector(focus)?.focus({ preventScroll: true });
        root.querySelector('button[data-action="save"]').disabled = !canSave();
      };
      box.addEventListener("click", async ev => {
        const { god, stereotype, favor } = ev.target.closest("button")?.dataset ?? {};
        if (god) { draft = chooseGod(draft, god, start); redraw(`[data-god="${god}"]`); }
        if (stereotype) { draft = chooseStereotype(draft, stereotype); redraw(`[data-stereotype="${stereotype}"]`); }
        if (favor) {
          await promptStatAdd(actor, { label: `Благосклонность — ${CHAOS_PATRONS.find(p => p.key === favor).label}`, path: `system.patronFavor.${favor}` });
          redraw(`[data-favor="${favor}"]`);
        }
      });
      root.querySelector('button[data-action="save"]').disabled = !canSave();
    }
  });
  // «Отменить» возвращает имя кнопки, крестик null.
  return result?.god ? result : null;
}

/** Лист: выбрать бога и Стереотип. Цены купленного пересчитает хук updateActor (стр. 23). */
export async function editPatron(actor) {
  const { patronGod: god = "", patronStereotype: stereotype = "" } = actor.system;
  const next = await openPatronPicker(actor, { picked: { god, stereotype } });
  if (next) await actor.update({ "system.patronGod": next.god, "system.patronStereotype": next.stereotype });
}
