// module/sheets/roll-window/sources.mjs
// Бонусы и штрафы, которые игрок включает в окне броска сам: родной мир, предметы,
// правила Черт и Талантов, надетая броня. Данные без разметки, форма окну не нужна.

import { matchesContext, homeworldRollMods } from "../../constants/homeworlds.mjs";
import { gearQualityRollMod } from "../../constants/quality.mjs";
import { actorHomeworldKey } from "../../apps/homeworlds.mjs";
import { isFeatureEnabled } from "../../constants/features.mjs";
import { armorSkillModsFor } from "../../combat/armor-properties.mjs";
import { lerneanIgnoresArmourPenalty } from "../../rules/lernean.mjs";
import { actorHasAspectPath } from "../../constants/aeldari-paths.mjs";
import { plain, ruName, splitNote } from "../attack/fields.mjs";
import { ruleNote } from "../attack/markup.mjs";

/** Выключенная подсистема убирает Происхождение и отсюда, а не только из шапки листа. */
const homeworldMods = (actor, ctx) => (isFeatureEnabled("homeworlds") ? homeworldRollMods(actorHomeworldKey(actor), ctx) : [])
  .map(m => ({ label: m.label, value: m.value, halve: !!m.halvePenalty, from: `Родной мир: ${m.world}` }));

/** flags.warhammer-dbc.rollMods предмета (запись «rollmod» Конструктора) и Качество снаряжения (стр. 165). */
function itemMods(actor, ctx, resolved) {
  const out = [];
  for (const it of actor.items) {
    const mods = it.getFlag("warhammer-dbc", "rollMods");
    const hits = Array.isArray(mods) ? mods.filter(m => matchesContext(m.when, ctx)) : [];
    if (!hits.length) continue;
    const from = ruName(it);
    out.push(...hits.map(m => ({ label: m.label, value: m.value, halve: !!m.halvePenalty, checked: !!m.preChecked, from })));
    // Строку Качества конвейер правил даёт сам, когда у предмета есть «Модификатор теста».
    const quality = gearQualityRollMod(it), id = `quality.${it.id ?? it.name}`;
    if (quality && ![...resolved.mods, ...resolved.autoMods].some(m => m.ruleId === id)) {
      out.push({ label: quality.label, value: quality.value, checked: true, from });
    }
  }
  return out;
}

/** Реестр правил (rules/resolve-test.mjs). ruleId нужен после броска: по нему узнают, что было отмечено. */
const ruleMods = resolved => resolved.mods.map(m => ({
  label: m.label, value: m.value, halve: !!m.halvePenalty, checked: !!m.preChecked, ruleId: m.ruleId, setChar: m.setChar, word: ruleNote(m)
}));

/** Тяжёлая, Скрытная и подобные свойства надетой брони: считаются на лету из реестра свойств. */
function armorSkillMods(actor, ctx) {
  if (ctx.kind !== "skill" || !ctx.skill) return [];
  const items = [...actor.items];
  return items.filter(it => it.type === "armor" && it.system.equipped)
    // Скрытность молчит, если поверх надета другая броня (combat/armor-properties.mjs::armorWornOver).
    .map(it => ({ label: ruName(it), value: armorSkillModsFor(it, items).mods[ctx.skill], from: "Броня" }))
    // Лернеец (Чемпион-Терминатор) не получает штрафов к Скрытности от брони.
    .filter(m => m.value && !lerneanIgnoresArmourPenalty(actor, ctx.skill, m.value));
}

/**
 * Аспектная броня без своего Пути: −20 на любой тест (стр. 228). R3-модификация снимает
 * штраф у чужих, система её не различает, поэтому это галочка, а не автоштраф.
 */
export const armorAspectMods = actor => [...actor.items]
  .filter(it => it.type === "armor" && it.system.equipped && (it.system.properties || []).includes("aspect"))
  .map(it => ({ it, path: it.system.propRatings?.aspect }))
  .filter(({ path }) => path && !actorHasAspectPath(actor.system, path))
  .map(({ it, path }) => ({ label: `${ruName(it)}: нет Пути «${path}»`, value: -20, from: "" }));

/** Число стоит в строке само: «…(+20)» и «Комби-Инструмент: +20 ремонт» его не повторяют. */
const noNumber = (label, value) => (value ? label.replace(/\s*\([+−-]\d+\)$/, "").replace(/: [+−-]\d+ /, ": ") : label);

/**
 * Всё, что можно включить на этом тесте.
 * @param {object} resolved resolveTest({ actor, ...ctx })
 * @returns {{label:string, note:string, value:number, halve?:boolean, checked?:boolean, ruleId?:string, setChar?:string, word?:string}[]}
 *   label уходит строкой в чек, note видна только в меню
 */
export function ownMods(actor, ctx, resolved) {
  const list = [...homeworldMods(actor, ctx), ...itemMods(actor, ctx, resolved), ...ruleMods(resolved),
    ...armorSkillMods(actor, ctx), ...armorAspectMods(actor)]
    .map(m => ({ ...m, value: Number(m.value) || 0, label: noNumber(plain(m.label), Number(m.value)) }));
  const names = list.map(m => splitNote(m.label)[0]);
  // Короткое имя, пока оно одно такое: «Дегустатор» на нюх и на вкус остаются с пояснением.
  return list.map((m, i) => {
    const alone = names.filter(n => n === names[i]).length === 1, [name, note] = alone ? splitNote(m.label) : [m.label, ""];
    return { ...m, label: name, note: [note, m.word, m.from !== name && m.from].filter(Boolean).join(", ") };
  });
}
