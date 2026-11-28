// module/apps/demon-weapon-forge.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Демонические Свойства оружия при Осквернении (стр. 429; core-8 п.3.1).
//
//  Книга: «Персонаж должен выбрать две из пяти таблиц… и бросить по ним,
//  выбирая любую для каждого из бросков… Одна из этих таблиц всегда Неделимый,
//  а другая посвящена одному из Богов. Если заключённый демон служит этому
//  Богу, он обязан… бросать хотя бы одно свойство по ней. Оружие не может
//  иметь одно свойство несколько раз, позволяя перебрасывать повторы… создатель
//  оружия может добавить или отнять до Inf демона к одному из бросков (после
//  бросков)». Раньше таблицу выбирал Math.random — теперь создатель, броски
//  идут через Roll Foundry.
//
//  Окна выбора — стандартные DialogV2; generateDemonProperties принимает их
//  функциями, чтобы логику проверял тест без Foundry.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { DW_GODS_MAP, demonPropertyRow, demonTableChoiceError } from "../constants/demon-weapon.mjs";

const godLabel = g => DW_GODS_MAP[g]?.label || "Неделимый";

/** Окно: по какой таблице бросать каждое свойство. null — отменено. */
export async function chooseDemonTables(count, god) {
  const tables = god === "undivided" ? ["undivided"] : [god, "undivided"];
  if (tables.length === 1) return Array(count).fill("undivided");
  const rows = Array.from({ length: count }, (_, i) => `<div class="form-group">
      <label>Свойство ${i + 1}</label>
      <select name="t${i}">${tables.map((t, k) => `<option value="${t}" ${(i === 0 ? k === 0 : k === 1) ? "selected" : ""}>${esc(godLabel(t))}</option>`).join("")}</select>
    </div>`).join("");
  for (;;) {
    const res = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Демонические Свойства — таблицы" },
      content: `<p>Выберите таблицу для каждого броска. Демон служит Богу «${esc(godLabel(god))}» — хотя бы одно свойство по его таблице.</p>${rows}`,
      ok: { label: "Бросить", callback: (ev, button) => Array.from({ length: count }, (_, i) => button.form.elements[`t${i}`].value) },
      rejectClose: false
    });
    if (!res) return null;
    const err = demonTableChoiceError(res, god);
    if (!err) return res;
    ui.notifications?.warn(err);
  }
}

/** Окно: какой бросок сдвинуть и на сколько (от −Inf до +Inf демона). null — без сдвига. */
export async function chooseInfAdjust(results, demonInf) {
  const inf = Math.max(0, Number(demonInf) || 0);
  if (!inf || !results.length) return null;
  const opts = results.map((r, i) => `<option value="${i}">${i + 1}. ${esc(godLabel(r.god))}: ${r.roll} — ${esc(r.name)}</option>`).join("");
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Демонические Свойства — сдвиг броска" },
    content: `<p>Можно добавить или отнять до Inf демона (${inf}) к одному из бросков.</p>
      <div class="form-group"><label>Бросок</label><select name="idx"><option value="-1">— не сдвигать —</option>${opts}</select></div>
      <div class="form-group"><label>Сдвиг</label><input type="number" name="adj" value="0" min="${-inf}" max="${inf}" step="1"/></div>`,
    ok: { label: "Готово", callback: (ev, button) => ({ index: Number(button.form.elements.idx.value), adj: Number(button.form.elements.adj.value) || 0 }) },
    rejectClose: false
  });
  if (!res || res.index < 0 || !res.adj) return null;
  return { index: res.index, adj: Math.max(-inf, Math.min(inf, res.adj)) };
}

async function d100() { return (await new Roll("1d100").evaluate()).total; }

/**
 * Свойства демонического оружия: таблицы выбирает создатель, повторы
 * перебрасываются, один бросок можно сдвинуть на ±Inf демона.
 * @returns {Promise<object[]|null>} null — создатель отменил выбор таблиц
 */
export async function generateDemonProperties({ count, god = "undivided", demonInf = 0,
  chooseTables = chooseDemonTables, chooseAdjust = chooseInfAdjust, rollFn = d100 }) {
  const tables = await chooseTables(count, god);
  if (!tables) return null;
  const out = [];
  const used = new Set();
  for (const t of tables) {
    let r, guard = 0;
    do { r = demonPropertyRow(t, await rollFn()); guard++; } while (used.has(r.name) && guard < 12);
    used.add(r.name);
    out.push(r);
  }
  const adj = await chooseAdjust(out, demonInf);
  if (adj && out[adj.index]) {
    const was = out[adj.index];
    out[adj.index] = demonPropertyRow(was.god, was.roll, adj.adj);
  }
  return out;
}
