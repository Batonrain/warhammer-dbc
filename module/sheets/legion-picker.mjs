// module/sheets/legion-picker.mjs
// Окно «Легион и орден» Астартес: геносемя, культура (её можно перенять у
// другого легиона, стр. 489) и Проклятье, если книга даёт из чего выбрать.
// Черты выдаёт applyLegion (apps/races.mjs), тем же путём, что Мастер создания.

import { singleWindow } from "../apps/aptitude-picker.mjs";
import { applyLegion } from "../apps/races.mjs";
import { buildChapterOptions, buildCultureLegionOptions, buildLegionOptions, curseChoicesOf, getChapter, getLegion, resolveCulture } from "../constants/legions.mjs";
import { esc } from "../helpers/utils.mjs";
import { infoRows } from "./duo-picker.mjs";
import { recalcAllAdvanceCosts } from "./tabs/advance.mjs";

const FIELDS = ["legion", "chapter", "cultureLegion", "cultureChapter"];

/** Другой легион: орден и Проклятье прежнего к нему не относятся. */
export function changeLegion(draft, field, value) {
  const next = { ...draft, [field]: value };
  if (field === "legion") next.chapter = "";
  if (field === "cultureLegion") next.cultureChapter = "";
  if (field === "legion" || field === "chapter") next.curse = curseChoicesOf(next.legion, next.chapter)[0]?.name ?? "";
  return next;
}

/** Черновик окна по листу: поля геносемени и Проклятье, уже лежащее Чертой. */
export function legionDraft(actor) {
  const draft = Object.fromEntries(FIELDS.map(k => [k, actor.system.geneSeed?.[k] || ""]));
  const have = [...actor.items].filter(i => i.type === "trait" && i.system?.source === "Легион").map(i => i.name);
  const picked = curseChoicesOf(draft.legion, draft.chapter).find(c => have.includes(`Проклятье: ${c.name}`));
  return { ...draft, curse: picked?.name ?? "" };
}

function bodyHtml(d) {
  const from = getChapter(d.legion, d.chapter) ?? getLegion(d.legion);
  const culture = d.cultureLegion ? resolveCulture(d.cultureLegion, d.cultureChapter)?.culture : from?.culture;
  const curses = curseChoicesOf(d.legion, d.chapter), curse = curses.length ? curses.find(c => c.name === d.curse)?.text : from?.curse;
  const pick = (field, label, options) => `<label>${label}<select name="${field}">${options}</select></label>`;
  return `<div class="legion-form">
      ${pick("legion", "Легион", buildLegionOptions(d.legion))}
      ${pick("chapter", "Орден или банда", buildChapterOptions(d.legion, d.chapter))}
      ${pick("cultureLegion", "Культура", buildCultureLegionOptions(d.cultureLegion))}
      ${d.cultureLegion ? pick("cultureChapter", "Культура ордена", buildChapterOptions(d.cultureLegion, d.cultureChapter)) : ""}
      ${curses.length ? pick("curse", "Проклятье", `<option value="">— без проклятья —</option>${curses.map(({ name: own }) => `<option${own === d.curse ? " selected" : ""}>${esc(own)}</option>`).join("")}`) : ""}
      <p>Навыки и Таланты, которые культура даёт на старте, выдаёт Мастер создания. Здесь меняются Черты легиона и цены развития.</p>
    </div>
    <div class="duo-info">${from ? infoRows([["Геносемя", esc(from.geneseed)], ["Культура", esc(culture)], ["Проклятье", esc(curse)]]) : "<p>Выберите легион слева.</p>"}</div>`;
}

/** @param {(list: Array, source: string) => Promise<number>} createTraits  выдача Черт списком, её даёт лист */
export const openLegionPicker = (actor, createTraits) => singleWindow(`legion:${actor.id}`, async shown => {
  let draft = legionDraft(actor);
  const answer = await foundry.applications.api.DialogV2.wait({
    window: { title: `Легион и орден: ${actor.name}`, resizable: true },
    classes: ["warhammer-dbc", "wh-holo", "wh-apt-picker", "wh-duo-picker"],
    position: { width: Math.min(900, window.innerWidth - 40), height: Math.min(620, window.innerHeight - 60) },
    content: `<div class="duo-body legion-body">${bodyHtml(draft)}</div>`,
    buttons: [
      { action: "save", label: "Применить", default: true, callback: () => draft },
      { action: "cancel", label: "Закрыть" }
    ],
    rejectClose: false,
    render: (_event, dialog) => {
      shown(dialog);
      const body = dialog.element.querySelector(".legion-body"), save = dialog.element.querySelector('button[data-action="save"]');
      save.disabled = !draft.legion;
      body.addEventListener("change", ev => {
        const { name, value } = ev.target;
        draft = changeLegion(draft, name, value);
        body.innerHTML = bodyHtml(draft);
        body.querySelector(`[name="${name}"]`)?.focus();
        save.disabled = !draft.legion;
      });
    }
  });
  if (!answer?.legion) return;
  await actor.update({ "system.geneSeed": Object.fromEntries(FIELDS.map(k => [k, answer[k]])) });
  // Культура делает Навыки и Таланты дружественными или враждебными: цены взятого меняются.
  await recalcAllAdvanceCosts(actor);
  await applyLegion(actor, { createTraits, curse: answer.curse });
});
