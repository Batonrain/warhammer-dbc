// module/combat/fail-reroll.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Свой переброс правил для тестов БЕЗ окна броска (пачка 11 сверки core,
//  Культуры Легионов, 04.12.2026). В окне переброс — радиокнопка до броска
//  (rules/roll-mods.mjs::ruleRerollsHtml); у тестов, что катятся сами (Жара/
//  Холод, вакуум, радиация, ритуал), окна нет — переброс берётся после Провала:
//  тот же первый доступный переброс области, тот же ограничитель «раз за сцену»
//  (commitRerollUse). Опасности среды перебрасываются сами (переброс после
//  Провала всегда выгоден); ритуал — с вопросом (условие «жертва разумного» знает игрок).
// ════════════════════════════════════════════════════════════════════════════

import { resolveTest } from "../rules/resolve-test.mjs";
import { selfRerollsOffered } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { esc } from "../helpers/utils.mjs";

/** Области, ради которых модуль и написан: их переброс берётся раньше общих («любой тест W»). */
const OWN_TARGETS = ["hazard", "ritual"];
const targetsOf = r => (Array.isArray(r?.target) ? r.target : [r?.target]);

/**
 * Свой переброс области теста, либо null. Только «лучший из»: «Несчастье» (keepWorst)
 * и «обмен цифр» (reverse) — не переброс Провала (как rules/defence-reroll.mjs).
 * Сначала переброс своей области (опасность среды, ритуал), потом остальные.
 */
export function failRerollFor(actor, ctx) {
  if (!actor) return null;
  const offered = selfRerollsOffered(actor, resolveTest({ actor, ...ctx }).rerolls ?? [])
    .filter(r => (r.mode ?? "keepBest") === "keepBest");
  return offered.find(r => targetsOf(r).some(t => OWN_TARGETS.includes(t))) ?? offered[0] ?? null;
}

/**
 * Переброс проваленного теста: новый d100, переброс отмечается потраченным.
 * @param {object} actor
 * @param {object} ctx       контекст теста (kind/char/флаги области)
 * @param {object} o
 * @param {number} o.threshold  Порог — новый исход считается по нему
 * @param {number} o.rv         первый бросок (для подписи)
 * @param {(reroll)=>Promise<boolean>} [o.confirm]  спросить игрока; нет — без вопроса
 * @returns {Promise<{roll, rv, success:boolean, deg:number, note:string}|null>}
 */
export async function rerollOnFail(actor, ctx, { threshold, rv, confirm = null } = {}) {
  const r = failRerollFor(actor, ctx);
  if (!r) return null;
  if (confirm && !(await confirm(r))) return null;
  const roll = await new Roll("1d100").evaluate();
  const { commitRerollUse } = await import("./angel-hunters.mjs");
  await commitRerollUse(actor, { limit: r.limit, sourceUuid: r.source?.uuid ?? "" });
  const out = testOutcome(roll.total, threshold);
  return { roll, rv: roll.total, success: out.success, deg: out.deg,
    note: `<div class="roll-threshold">🎲 ${esc(r.label)}: переброс ${rv} → <b>${roll.total}</b></div>` };
}

/** Вопрос «перебросить?» для ритуала (Освятители, Красное Эхо). */
export function confirmRitualReroll(reroll) {
  return foundry.applications.api.DialogV2.confirm({
    window: { title: "Переброс ритуала" },
    content: `<p>Ритуал провален. ${esc(reroll.label)} — перебросить?</p>`,
    yes: { label: "Перебросить" },
    no: { label: "Нет", default: true },
    rejectClose: false
  });
}
