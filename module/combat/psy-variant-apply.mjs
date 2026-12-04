// module/combat/psy-variant-apply.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Окна выбора варианта психосилы (6-core) — обвязка Foundry. Чистая часть и
//  книга — rules/psy-variant-apply.mjs; окно — UI (apps/psy-variant-choice.mjs).
//
//   • psyVariantOnSuccess — успешная манифестация: поддержание (Био-Пушка,
//     Лепка Плоти, Живой Панцирь), у Веретена Судьбы — Раны и Очки Бесчестия,
//     затем окно выбора.
//   • applyPsyVariant — выбор принят (событие wdbcPsyVariantChosen, в том числе
//     «✎ сменить» на листе): прежние предметы варианта сняты, новые выданы.
//   • fateLoomEnded / fateLoomTurnStart — конец срока и начало Хода Веретена.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { summonsOf, summonedBy } from "../rules/summoned-weapon.mjs";
import { psyVariantKind, psyVariantSummary } from "../rules/psy-variant-specs.mjs";
import {
  PSY_VARIANT_SUMMON, variantTraitPlan, variantTraitData, variantDirectItems, ownTraitRating,
  psyVariantActive, SUSTAINED_VARIANTS, guiseDeceiveBonus, fateLoomWoundsUp, fateLoomWoundsDown, fateLoomRounds
} from "../rules/psy-variant-apply.mjs";
import { psyTimedState, PSY_TIMED_FLAG, combatOfCaster } from "../rules/psy-duration.mjs";

const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;

/** Удавшаяся манифестация одной из пяти сил: поддержание, Веретено, окно. */
export async function psyVariantOnSuccess(actor, power, { deg = 1, epr = 0, wasActive = false } = {}) {
  const kind = psyVariantKind(power);
  if (!kind || !actor) return false;
  // Веретено: «Эту силу нельзя манифестировать повторно, пока она активна» (стр. 348).
  if (kind === "fateLoom" && wasActive) {
    await postTestCard(actor, { title: `${esc(power.name)} — ${esc(actor.name)}`,
      lines: [line("Веретено ещё действует — повторная манифестация не действует (стр. 348).")] }, { sound: false });
    return true;
  }
  if (SUSTAINED_VARIANTS.includes(kind) && !power.system?.isSustained) await power.update({ "system.isSustained": true });
  if (kind === "fateLoom") await fateLoomStart(actor, power, epr);
  const { openPsyVariantSpec } = await import("../apps/psy-variant-choice.mjs");
  // Окно само вызывает событие wdbcPsyVariantChosen — выдачу делает applyPsyVariant.
  await openPsyVariantSpec(power, { deg, pr: epr });
  return true;
}

/** Трейты компендиума для плана (по одному fromUuid на Трейт). */
async function traitItems(actor, power, plan) {
  const out = [];
  for (const g of plan) {
    const src = await fromUuid(`Compendium.warhammer-dbc.traits.Item.${g.id}`).catch(() => null);
    if (!src) { console.warn(`warhammer-dbc | вариант психосилы: нет Трейта ${g.id} в компендиуме`); continue; }
    out.push(variantTraitData(src.toObject(), { rating: g.rating, power, noAttack: g.noAttack }));
  }
  return out;
}

/**
 * Выбор принят: снять прежнее, выдать новое. Сила не действует (развеяна,
 * срок вышел) — выбор только запоминается, выдачи нет.
 * @returns {Promise<string[]>} подписи выданного
 */
export async function applyPsyVariant({ actor, power, kind, picks, deg = 1, pr = 0 } = {}) {
  actor ??= power?.parent ?? null;
  if (!actor || !power || !kind) return [];
  const old = summonsOf(actor, power.id).filter(i => summonedBy(i)?.kind === PSY_VARIANT_SUMMON);
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  if (!psyVariantActive(power, { worldTime: game.time?.worldTime ?? 0, combat: combatOfCaster(actor) })) return [];
  const ab = num(actor.system?.characteristics?.ag?.bonus);
  const plan = variantTraitPlan(kind, picks, { ab, hasOf: key => ownTraitRating(actor, key, power.id) });
  const data = [...await traitItems(actor, power, plan), ...variantDirectItems(kind, power, picks, { pr })];
  if (data.length) await actor.createEmbeddedDocuments("Item", data);
  const names = data.map(d => `${d.name}${d.type === "trait" && d.system?.hasRating && d.system?.rating ? ` (${d.system.rating})` : ""}`);
  const lines = [];
  if (names.length) lines.push(line(`На листе: ${names.map(n => `<b>${esc(n)}</b>`).join(", ")}.`));
  if (kind === "fleshMould" && picks?.mode === "guise")
    lines.push(line([...(picks.sample ?? [])].length ? "Внешность цели — идеальное сходство (образец плоти или крови)."
      : `Внешность цели: для сходства — тест Deceive +${guiseDeceiveBonus(deg)}.`));
  if (kind === "livingCarapace" || kind === "fleshMould" || kind === "bioCannon")
    lines.push(line("Носимая броня без «Второй Кожи» может мешать — решает ГМ."));
  if (kind === "daemonMantle") lines.push(line("Раны 0 — Мантия развеивается, Оглушение на 1 Раунд."));
  await postTestCard(actor, { title: `${esc(power.name)} — ${esc(psyVariantSummary(kind, picks, { pr }) || "вариант")}`, lines }, { sound: false });
  return names;
}

// ── Веретено Судьбы (стр. 348) ──────────────────────────────────────────────

async function fateLoomStart(actor, power, epr = 0) {
  const { actorInfamyValue, actorInfamyMax, changeActorInfamy } = await import("../apps/infamy-points.mjs");
  // Срок «1d5+PR Раундов» — метка срока на силе (как у прочих «Длительное»); пока она есть, сила действует.
  const durRoll = await new Roll("1d5").evaluate();
  const rounds = fateLoomRounds(durRoll.total, epr);
  await power.setFlag("warhammer-dbc", PSY_TIMED_FLAG,
    psyTimedState({ amount: rounds, unit: "round" }, { worldTime: game.time?.worldTime ?? 0, combat: combatOfCaster(actor) }));
  const { syncItemEffectsDisabled } = await import("../apps/effects.mjs");
  await syncItemEffectsDisabled(power);
  const roll = await new Roll("1d5").evaluate();
  const cur = num(actor.system?.wounds?.value);
  const up = fateLoomWoundsUp(cur, roll.total);
  if (up != null) await actor.update({ "system.wounds.value": up });
  const lack = Math.max(0, num(actorInfamyMax(actor)) - num(actorInfamyValue(actor)));
  if (lack) await changeActorInfamy(actor, lack);
  await postTestCard(actor, { title: `${esc(power.name)} — ${esc(actor.name)}`,
    lines: [line(`Срок: 1d5 (${durRoll.total}) + PR ${Math.max(0, Number(epr) || 0)} = <b>${rounds}</b> Раундов.`),
      line(`Раны: 1d5 = <b>${roll.total}</b>${up != null ? ` — подняты с ${cur} до ${up}` : ` — текущие (${cur}) не ниже, без изменений`}.`),
      line(`Очки Бесчестия восстановлены${lack ? ` (+${lack})` : " (и так полные)"}. Каждый Ход +1; тратить их на лечение нельзя.`),
      line("По окончании: несгоревшие Очки Бесчестия теряются, Раны — до 0.")] }, { rolls: [durRoll, roll], sound: false });
}

/** Начало Хода колдуна: +1 Очко Бесчестия, пока Веретено действует. */
export async function fateLoomTurnStart(actor) {
  const loom = [...(actor?.items ?? [])].find(i => psyVariantKind(i) === "fateLoom" && psyVariantActive(i));
  if (!loom) return false;
  const { actorInfamyValue, actorInfamyMax, changeActorInfamy } = await import("../apps/infamy-points.mjs");
  if (num(actorInfamyValue(actor)) >= num(actorInfamyMax(actor))) return false;
  await changeActorInfamy(actor, 1);
  return true;
}

/** Срок Веретена вышел: Очки Бесчестия сгорают, Раны — до 0. */
export async function fateLoomEnded(actor, power) {
  if (!actor || psyVariantKind(power) !== "fateLoom") return false;
  const { actorInfamyValue, changeActorInfamy } = await import("../apps/infamy-points.mjs");
  const ip = num(actorInfamyValue(actor));
  if (ip > 0) await changeActorInfamy(actor, -ip);
  const down = fateLoomWoundsDown(actor.system?.wounds?.value);
  if (down != null) await actor.update({ "system.wounds.value": down });
  await postTestCard(actor, { title: `${esc(power.name)} — конец`,
    lines: [line(`Очки Бесчестия сгорели${ip ? ` (−${ip})` : ""}; Раны${down != null ? " опущены до 0" : " и так не выше 0"}.`)] }, { sound: false });
  return true;
}

