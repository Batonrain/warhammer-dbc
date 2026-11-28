// module/combat/enunciation.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЭНУНЦИЯ (стр. 436, core-9 п.3) — Foundry-сторона rules/enunciation.mjs.
//
//  speakEnunciation(item) — код кнопки «Произнести» (запись kind:"script" на
//  предмете-Энунциации, apps/item-script.mjs): допуск по шести наборам, раз в
//  Раунд, без теста; цена — непоглощаемый R в голову и урон в I и F (демону
//  вдвое и тест Нестабильности), «Сила Имён» её отменяет. Эффект силы с
//  заданными Успехами и эPR — карточкой для Мастера.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import {
  ENUNCIATION_SETS, ENUNCIATION_ROUND_FLAG, enunciationQualifies, enunciationAllowedThisRound,
  isEnunciationDaemon, enunciationData
} from "../rules/enunciation.mjs";

const NS = "warhammer-dbc";
const hasTalent = (actor, name) => [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, name));

/**
 * Кнопка «Произнести». Строка — отказ.
 * @param {Item} item  предмет-Энунциация
 * @param {{named?:boolean}} [opts]  named — «Сила Имён» решена заранее (тесты); иначе окно
 */
export async function speakEnunciation(item, { named = null } = {}) {
  const actor = item?.actor ?? item?.parent ?? null;
  if (!actor) return ui.notifications?.warn("Энунциацию произносит персонаж-владелец.") || "нет владельца";
  const set = enunciationQualifies(actor, hasTalent);
  if (!set) {
    return ui.notifications?.warn(`${actor.name} не может произнести Энунциацию — нужен один из наборов: ${ENUNCIATION_SETS.map(s => s.label).join("; ")}.`) || "нет допуска";
  }
  const { roundTag } = await import("./kenetai-state.mjs");
  const tag = roundTag();
  if (!enunciationAllowedThisRound(actor.getFlag?.(NS, ENUNCIATION_ROUND_FLAG), tag)) {
    return ui.notifications?.warn(`${actor.name}: Энунциация — не больше одной за Раунд.`) || "уже в этом Раунде";
  }
  if (named == null) {
    named = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Энунциация — ${actor.name}` },
      content: `<p>Дополнить фразу именем цели («Сила Имён»)? Верное имя отменяет урон произносящему; неверное — фраза не срабатывает, но урон наносится (решает Мастер).</p>`,
      yes: { label: "Назвать имя цели" }, no: { label: "Без имени" }, rejectClose: false
    });
  }
  // Окно закрыто крестиком — это отказ произносить, не «без имени» (ревью core-9).
  if (named == null) return "отменено";
  if (tag) await actor.setFlag(NS, ENUNCIATION_ROUND_FLAG, tag);

  const d = enunciationData(item);
  const lines = [
    `Эффект: <b>${esc(d.power || item.name)}</b>${d.mode ? ` (${esc(d.mode)})` : ""} — <b>${d.successes}</b> Успех(ов), эPR <b>${d.epr}</b>, без теста. Поддержание не влияет на tPR и Феномены, Атака и Концентрация теряют свой тип (эффект — по карточке силы).`,
    `Допуск: ${esc(set.label)}. До конца Раунда персонаж не может говорить.`
  ];
  const rolls = [];
  if (named) {
    lines.push("Сила Имён: имя цели названо — урона произносящему нет.");
  } else {
    const roll = await new Roll(d.cost).evaluate();
    rolls.push(roll);
    const daemon = isEnunciationDaemon(actor);
    const n = roll.total * (daemon ? 2 : 1);
    const { applyWoundLoss } = await import("../rules/wounds.mjs");
    const res = await applyWoundLoss(actor, n);
    const { applyCharDamage } = await import("./char-damage.mjs");
    const di = await applyCharDamage(actor, "int", n, { cause: "enunciation" });
    const df = await applyCharDamage(actor, "fel", n, { cause: "enunciation" });
    lines.push(`Цена${daemon ? " (демон — вдвое)" : ""}: <b>${n}</b> непоглощаемого R Dmg в голову (Раны ${res.currentWounds} → ${res.newWounds}${res.gotCritical ? `, крит. ${res.newCritical}` : ""}), I ${di.before} → ${di.after}, F ${df.before} → ${df.after}.`);
    const after = { ...actor, system: { ...actor.system, characteristics: { ...actor.system?.characteristics,
      int: { ...actor.system?.characteristics?.int, total: di.after }, fel: { ...actor.system?.characteristics?.fel, total: df.after } } } };
    if (!enunciationQualifies(after, hasTalent)) lines.push(`<b>${esc(actor.name)} больше не может произносить Энунциации</b>, пока не вылечит урон в I и F.`);
    if (daemon) {
      const { rollInstabilityTest } = await import("./warp-instability.mjs");
      lines.push("Демон: сразу тест на Нестабильность (карточка ниже).");
      await postEnunciationCard(actor, item, lines, rolls);
      await rollInstabilityTest(actor);
      return undefined;
    }
  }
  await postEnunciationCard(actor, item, lines, rolls);
  return undefined;
}

async function postEnunciationCard(actor, item, lines, rolls) {
  await postTestCard(actor, { icon: `${rollIcon("warp", "#c06fff")} `, title: `Энунциация «${esc(item.name)}» — ${esc(actor.name)}`,
    lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { rolls });
}
