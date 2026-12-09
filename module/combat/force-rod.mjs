// module/combat/force-rod.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосиловой Жезл (core стр. 262) — кнопки предмета и заключение силы.
//  Правила — rules/force-rod.mjs.
//
//  • «Следующая манифестация — в жезл» (взвод): при успешном психотесте
//    (sheets/tabs/psychic.mjs::executePsychotest → storeInForceRod) Успехи и эPR
//    ложатся в жезл, Феномены уже сыграны, эффекта силы нет.
//  • «Разрядить» (полудействие, только зарядивший): та же сила манифестируется
//    без теста — путь Энунциации (opts.enunciation с подписью «Психосиловой Жезл»).
//  • «Спустить заряд» (свободное, кто угодно): сила пропадает без вреда.
//  Good.Q (заключить поддерживаемую силу) — за столом (Разобрать).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import {
  rodState, rodStoreRefusal, rodStoreState, rodRemoveState, rodCanDischarge, rodDischargeOpts, rodCapacity, FORCE_ROD_FLAG
} from "../rules/force-rod.mjs";

const NS = "warhammer-dbc";

/** Заключить успешную манифестацию в жезл. { ok, line }. */
export async function storeInForceRod(rod, actor, power, { deg = 1, ePR = 1, profileIdx = -1, variantIdx = -1 } = {}) {
  const why = rodStoreRefusal(rod, { powerUuid: power?.uuid ?? "", epr: ePR });
  if (why) return { ok: false, line: `<div class="roll-threshold" style="font-size:0.85em;">Психосиловой Жезл: ${esc(why)} — сила высвобождается как обычно.</div>` };
  await rod.setFlag(NS, FORCE_ROD_FLAG, rodStoreState(rod, {
    powerUuid: power?.uuid ?? "", powerName: power?.name ?? "", deg: Math.max(1, Number(deg) || 1), epr: Math.max(1, Number(ePR) || 1),
    psykerUuid: actor?.uuid ?? "", psykerName: actor?.name ?? "", profileIdx, variantIdx
  }));
  return { ok: true, line: `Сила заключена в Психосиловом Жезле — ${deg} Усп., эPR ${ePR}; разрядить полудействием (кнопка жезла).` };
}

/** Кнопка: взвести / снять взвод. */
export async function armForceRod(item) {
  if (!item?.actor) return "Жезл должен быть у псайкера.";
  if (item.system?.stored) return "Жезл не в руке («Хранится»).";
  const st = rodState(item);
  if (!st.armed && st.stored.length >= rodCapacity(item)) return `${item.name}: жезл полон — разрядите или спустите заряд.`;
  await item.setFlag(NS, FORCE_ROD_FLAG, { ...st, armed: !st.armed });
  ui.notifications?.info(`${item.name}: ${!st.armed ? "следующая успешная манифестация уйдёт в жезл" : "взвод снят"}.`);
  return null;
}

/** Выбрать одну из сохранённых сил (одна — без вопроса). null — отмена. */
async function pickStored(item, title) {
  const { stored } = rodState(item);
  if (!stored.length) return null;
  if (stored.length === 1) return 0;
  const options = stored.map((s, i) => `<option value="${i}">${esc(s.powerName)} (${s.deg} Усп., эPR ${s.epr}, ${esc(s.psykerName)})</option>`).join("");
  const v = await foundry.applications.api.DialogV2.prompt({
    window: { title }, content: `<div class="atk-dlg-row"><label>Сила:</label><select name="idx">${options}</select></div>`,
    ok: { label: "Выбрать", callback: (event, button) => button.form.elements.idx.value }
  }).catch(() => null);
  return v == null ? null : Number(v);
}

/** Кнопка: разрядить (полудействие) — сила как только что манифестированная. */
export async function dischargeForceRod(item) {
  const actor = item?.actor;
  if (!actor) return "Жезл должен быть у псайкера.";
  if (item.system?.stored) return "Жезл не в руке («Хранится»).";
  if (!rodState(item).stored.length) return `${item.name}: жезл пуст.`;
  const idx = await pickStored(item, `${item.name}: разрядить`);
  if (idx == null) return true;
  const entry = rodState(item).stored[idx];
  if (!rodCanDischarge(entry, actor)) return `Разрядить жезл может только зарядивший (${entry.psykerName}); остальные — только спустить заряд.`;
  const power = await fromUuid(entry.powerUuid).catch(() => null);
  if (!power) return `Сила «${entry.powerName}» больше не найдена у ${actor.name} — спустите заряд.`;
  const { spendActionPoints } = await import("./action-economy.mjs");
  if (!await spendActionPoints(actor, 1, { physical: false })) return "Разряд жезла — полудействие: ОД не хватает.";
  await item.setFlag(NS, FORCE_ROD_FLAG, rodRemoveState(item, idx));
  const { executePsychotest } = await import("../sheets/tabs/psychic.mjs");
  await executePsychotest(actor, power, rodDischargeOpts(entry));
  return null;
}

/** Кнопка: спустить заряд (свободное действие, кто угодно) — без вреда. */
export async function ventForceRod(item) {
  const actor = item?.actor;
  if (!rodState(item).stored.length) return `${item?.name ?? "Жезл"}: жезл пуст.`;
  const idx = await pickStored(item, `${item.name}: спустить заряд`);
  if (idx == null) return true;
  const entry = rodState(item).stored[idx];
  await item.setFlag(NS, FORCE_ROD_FLAG, rodRemoveState(item, idx));
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">✨ Психосиловой Жезл</div><div class="roll-threshold">${esc(actor?.name ?? "")} спускает заряд «${esc(entry.powerName)}»: свечение, эфирные молнии и волна психического холода — без вреда.</div></div>` });
  return null;
}
