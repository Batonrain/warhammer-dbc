// module/sheets/dossier-context.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Вкладка «Досье»: кто этот персонаж. Раса, архетип, элитные архетипы, бог,
//  Склонности и происхождение. В просмотре это текст, в режиме развития те же
//  строки получают кнопки и списки (templates/actor/parts/tab-dossier.hbs).
//
//  Читает готовый контекст листа (buildGetData, characterContext) и предметы
//  актора, сам ничего не пишет.
// ════════════════════════════════════════════════════════════════════════════

import { actorArchetypeItem, archetypeEntries } from "../apps/archetypes.mjs";
import { aptitudeLine } from "../apps/aptitude-picker.mjs";
import { patronLine } from "../apps/patron-picker.mjs";
import { raceDef, subraceEntries } from "../apps/race-library.mjs";
import { splitBiName, mainName } from "../helpers/bi-name.mjs";
import { esc } from "../helpers/utils.mjs";
import { eliteOrdinal } from "../rules/elite-requirements.mjs";
import { eliteTakenForPrice } from "../rules/fated-path.mjs";
import { aptitudesOf } from "./tabs/advance.mjs";

/** Текст без разметки, не длиннее max: режется по концу фразы. */
export function clipText(html, max = 280) {
  const text = String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const stop = text.lastIndexOf(". ", max);
  return stop > max / 2 ? text.slice(0, stop + 1) : `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

// ── Раса и архетип ──────────────────────────────────────────────────────────

function raceCard({ raceSlot: slot }) {
  return slot && { ...splitBiName(slot.name), applied: slot.applied, desc: clipText(raceDef(slot.key)?.desc) };
}

function subraceCard({ subraceSlot: slot, showSubrace, subraceHint }) {
  if (!showSubrace) return null;
  return { hint: subraceHint, picked: slot && { ...splitBiName(slot.name), applied: slot.applied, desc: clipText(subraceEntries()[slot.key]?.effect) } };
}

function archetypeCard(actor, ctx) {
  const opt = (ctx.archetype?.groups ?? []).flatMap(g => g.opts ?? []).find(o => o.selected && o.key);
  if (!opt) return null;
  const def = archetypeEntries()[opt.key] ?? {}, img = actorArchetypeItem(actor)?.img || def.img || "";
  return { ...splitBiName(opt.name), img: /\.svg$/i.test(img) ? "" : img, desc: clipText(def.trait?.benefit || def.desc, 340) };
}

// ── Элитные архетипы ────────────────────────────────────────────────────────

/**
 * Взятые архетипы по порядку: имена из полей актора, к ним предметы. Без
 * предмета остаётся имя, вписанное руками до переезда архетипов в предметы.
 */
export function eliteRows(actor) {
  const items = [...actor.items].filter(i => i.type === "eliteArchetype");
  const names = [actor.system.eliteArchetype, ...(actor.system.eliteArchetypesExtra ?? [])].map(n => String(n ?? "").trim()).filter(Boolean);
  return [...new Set([...names, ...items.map(i => i.name)])].map((name, i) => {
    const item = items.find(it => it.name === name), s = item?.system ?? {};
    return {
      ...splitBiName(name), name, id: item?.id ?? "", nth: eliteOrdinal(i), paid: Number(s.paidCost) || 0,
      chars: s.charBonus || "", traits: [...(s.traits ?? [])].map(mainName).join(", ")
    };
  });
}

/** «следующий стоит вдвое дороже»; пусто, пока не взято ни одного. */
export function nextEliteText(taken) {
  if (!taken) return "";
  const times = String(2 ** taken), word = /[234]$/.test(times) ? "раза" : "раз";
  return `следующий стоит ${["вдвое", "вчетверо"][taken - 1] ?? `в ${times} ${word}`} дороже`;
}

// ── Происхождение ───────────────────────────────────────────────────────────

const optionsHtml = (list, selected, none) => `<option value="">${none}</option>`
  + list.map(o => `<option value="${esc(o.key)}"${o.key === selected ? " selected" : ""}>${esc(o.label)}</option>`).join("");

/**
 * Строки происхождения: { label, value, text, field }. field говорит, чем строку
 * правят: поле актора (name) списком или вводом, список со своим обработчиком
 * (cls) или окно легиона (legion).
 */
function originRows(actor, ctx) {
  const s = actor.system, rows = [];
  const add = (label, value, text, field) => rows.push({ label, value: value || "", text: text || "", field });
  const book = (label, name, picked, options) => add(label, picked?.label ?? picked?.name, [picked?.chars, picked?.special].filter(Boolean).join(". "), { name, options });

  if (s.subrace === "navigator") add("Дом Навигатора", s.navigatorHouse, "", { name: "system.navigatorHouse", input: true });
  if (ctx.isYnnari) add("Прошлое", mainName(ctx.ynnariPastLabel ?? ""), "Бывшая раса, её бонусы наследуются",
    { name: "system.ynnariPast", options: optionsHtml(ctx.ynnariPastOptions, s.ynnariPast, "— не выбрано —") });
  if (ctx.isHarlequin) add("Прошлое", mainName(ctx.harlequinPastLabel ?? ""), "Изначальная раса, её бонусы наследуются",
    { name: "system.harlequinPast", options: optionsHtml(ctx.harlequinPastOptions, s.harlequinPast, "— не выбрано —") });
  if (ctx.isAeldari) add("Линия", s.lineageOrigin, "", { name: "system.lineageOrigin", input: true });
  if (ctx.showWorldOrigin) book("Мир-Корабль", "system.world", ctx.selectedWorld, ctx.worldOptions);
  if (ctx.isDrukhari) {
    book("Кабал, Культ или Ковен", "system.drukhariFaction", ctx.selectedDrukhariFaction, ctx.drukhariFactionOptions);
    book("Район Комморага", "system.drukhariDistrict", ctx.selectedDrukhariDistrict, ctx.drukhariDistrictOptions);
  }
  // Корсарские банды общие: в них ходят и Аэльдари, и Друкхари.
  if (ctx.showWorldOrigin || ctx.isDrukhari) book("Корсарская Банда", "system.band", ctx.selectedBand, ctx.bandOptions);
  if (ctx.isHarlequin) book("Маска", "system.harlequinMasque", ctx.selectedMasque, ctx.masqueOptions);
  if (ctx.isAstartes) {
    add("Геносемя", ctx.headerGeneSeedName, ctx.geneSeedText, { legion: true });
    add("Культура", ctx.headerCultureName, ctx.cultureText, { legion: true });
  }
  if (ctx.homeworld) add("Родной мир", ctx.homeworld.label, [ctx.homeworld.charLabel, ctx.homeworld.featureName].filter(Boolean).join(". "),
    { cls: "hw-select", options: optionsHtml([{ key: "random", label: "🎲 Выбрать случайно" }, ...ctx.homeworld.options], ctx.homeworld.current, "— не выбран —") });
  if (ctx.divination) add("Предсказание", ctx.divination.label, ctx.divination.effect,
    { cls: "dv-select", options: optionsHtml([{ key: "random", label: "🎲 Бросить к100" }, ...ctx.divination.options.map(o => ({ key: o.key, label: o.name }))], ctx.divination.current, "— не выбрано —") });
  return rows;
}

/** @param {object} ctx  контекст, собранный buildGetData() и characterContext() */
export function dossierContext(actor, ctx) {
  const elites = eliteRows(actor);
  return {
    race: raceCard(ctx),
    subrace: subraceCard(ctx),
    archetype: archetypeCard(actor, ctx),
    elites,
    eliteSpent: elites.reduce((sum, e) => sum + e.paid, 0),
    eliteNext: nextEliteText(eliteTakenForPrice(actor)),
    god: patronLine({ god: actor.system.patronGod, stereotype: actor.system.patronStereotype }),
    aptLine: aptitudeLine(aptitudesOf(actor)),
    origin: originRows(actor, ctx),
    aspirations: (ctx.aspirationSlots ?? []).map(a => ({ ...a, ...splitBiName(a.name) }))
  };
}
