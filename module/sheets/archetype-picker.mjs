// module/sheets/archetype-picker.mjs
// Окно «Архетип»: архетипы, открытые расе и субрасе персонажа, с артом, Чертой,
// Ранами и снаряжением. Список и выдачу считает apps/archetypes.mjs.

import { applyArchetype, archetypeEntries, archetypeSheetContext } from "../apps/archetypes.mjs";
import { mainName, splitBiName } from "../helpers/bi-name.mjs";
import { esc } from "../helpers/utils.mjs";
import { duoPicker, infoRows } from "./duo-picker.mjs";

const art = def => def?.img && !/\.svg$/i.test(def.img) ? def.img : "";

function infoHtml(key) {
  const def = archetypeEntries()[key];
  if (!def) return `<p>Выберите архетип слева.</p>`;
  const { main, alt } = splitBiName(def.name);
  // desc и benefit ядро чистит при записи: экранирование показало бы теги текстом.
  return `${art(def) ? `<img class="duo-art" src="${esc(art(def))}" alt="">` : ""}<h2>${esc(main)}</h2><small>${esc(alt)}</small>
    <div>${def.desc || ""}</div>${def.trait?.benefit ? `<p>${def.trait.benefit}</p>` : ""}
    ${infoRows([["Навыки", esc(def.skills)], ["Таланты", esc(def.talents)], ["Раны", esc(def.wounds)], ["Снаряжение", esc(def.gear)]])}`;
}

/** Выбрать архетип. Прежний снимается со всем, что выдал. */
export async function openArchetypePicker(actor) {
  const { groups } = archetypeSheetContext(actor);
  const opts = groups.flatMap(g => g.opts.map(o => ({ ...o, group: g.label })));
  const now = opts.find(o => o.selected)?.key ?? "";
  const answer = await duoPicker(`arch:${actor.id}`, {
    title: `Архетип: ${actor.name}`,
    rows: () => opts.map(o => ({
      key: o.key, name: mainName(o.name), find: o.name, group: o.group, img: art(archetypeEntries()[o.key]),
      ...(o.key === now ? { note: "сейчас", tone: "ok" } : {})
    })),
    picked: now || opts[0]?.key || "",
    info: infoHtml,
    save: key => ({ label: now ? "Сменить архетип" : "Выбрать архетип", disabled: !key || key === now }),
    extra: now ? [{ action: "clear", label: "Снять архетип" }] : []
  });
  if (answer) await applyArchetype(actor, answer.action === "clear" ? "" : answer.key);
}
