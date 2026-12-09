// module/combat/warp-instability.mjs — Foundry-обвязка Варп-Нестабильности (правила — rules/warp-instability.mjs).
import { hasRuleFlag } from "../rules/flags.mjs";
import { updateOrRelay } from "./command-state.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { applyWoundLoss } from "../rules/wounds.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { chaosIconInstabilityBonus } from "../rules/chaos-icon.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { insorcistAnchorsDemon, insorcistOnBanished } from "./insorcist-warp.mjs";
import { inPariahVoid, voidInstabilityPenalty, PARIAH_VOID } from "../rules/null-zones.mjs";
import {
  WARP_INSTABILITY_CAP, WARP_INSTAB_HURT_FLAG, WARP_INSTAB_DEALT_FLAG, WARP_BANISHED_FLAG,
  instabilityTestNeeded, instabilityDamageFormula, shouldBanish
} from "../rules/warp-instability.mjs";

const NS = "warhammer-dbc";
const flagOf = (actor, k) => actor?.flags?.[NS]?.[k] ?? actor?.getFlag?.(NS, k);

/** Цель получила непоглощённый урон. */
export async function warpInstabilityOnHurt(actor, netDamage) {
  if ((Number(netDamage) || 0) <= 0 || !hasRuleFlag(actor, WARP_INSTABILITY_CAP)) return;
  if (!flagOf(actor, WARP_INSTAB_HURT_FLAG)) await updateOrRelay(actor, { [`flags.${NS}.${WARP_INSTAB_HURT_FLAG}`]: true });
}

/** Атакующий нанёс непоглощённый урон. */
export async function warpInstabilityOnDealt(attackerUuid, netDamage) {
  if (!attackerUuid || (Number(netDamage) || 0) <= 0) return;
  const attacker = await fromUuid(attackerUuid).catch(() => null);
  if (!attacker || !hasRuleFlag(attacker, WARP_INSTABILITY_CAP)) return;
  if (!flagOf(attacker, WARP_INSTAB_DEALT_FLAG)) await updateOrRelay(attacker, { [`flags.${NS}.${WARP_INSTAB_DEALT_FLAG}`]: true });
}

/** Изгнание в Варп: Раны не уходят в минус, токены скрыты, карточка в чат. */
export async function banishToWarp(actor, loss) {
  await updateOrRelay(actor, {
    "system.wounds.critical": Number(loss?.currentCritical) || 0,
    [`flags.${NS}.${WARP_BANISHED_FLAG}`]: true
  });
  for (const t of actor.getActiveTokens?.(false, true) ?? []) await t.update?.({ hidden: true });
  await postTestCard(actor, {
    icon: rollIcon("skull", "#c070ff"), title: `Изгнан в Варп — ${esc(actor.name)}`,
    outcome: `<span class="roll-failure">Раны ниже 0: ${esc(actor.name)} изгнан в Варп вместо Отрицательных Ран.</span>`
  });
  await insorcistOnBanished(actor);
}

/**
 * W Парий, чья Пустота накрыла актора: Черта-метка ауры несёт auraSource —
 * uuid Черты Парии на его акторе (regions/auras.mjs).
 */
export function pariahWpsAround(actor) {
  const out = [];
  for (const item of actor?.items ?? []) {
    const src = item?.flags?.[NS]?.auraSource;
    if (!src) continue;
    const caps = (item.flags?.[NS]?.mechanics ?? []).flatMap(g => g.entries ?? []).map(e => e.capabilityKey);
    if (!caps.includes(PARIAH_VOID)) continue;
    const pariah = globalThis.fromUuidSync?.(src)?.parent;
    const w = Number(pariah?.system?.characteristics?.wp?.total);
    if (Number.isFinite(w)) out.push(w);
  }
  return out;
}

/** Конец Хода демона: тест W+0, провал — Energy-урон без поглощения; затем сброс отметок. */
export async function warpInstabilityTurnEnd(actor) {
  if (!actor || !hasRuleFlag(actor, WARP_INSTABILITY_CAP) || flagOf(actor, WARP_BANISHED_FLAG)) return;
  const hurt = !!flagOf(actor, WARP_INSTAB_HURT_FLAG);
  const dealt = !!flagOf(actor, WARP_INSTAB_DEALT_FLAG);
  const reset = { [`flags.${NS}.-=${WARP_INSTAB_HURT_FLAG}`]: null, [`flags.${NS}.-=${WARP_INSTAB_DEALT_FLAG}`]: null };
  const inVoid = inPariahVoid(actor);
  if (!instabilityTestNeeded({ hurt, dealt, inVoid })) {
    if (hurt || dealt) await updateOrRelay(actor, reset);
    return;
  }
  // Инзорцизм: рядом с Инзорцистом (не дальше W м) призванный проходит тест сам.
  const anchor = insorcistAnchorsDemon(actor);
  if (anchor) {
    await postTestCard(actor, {
      icon: rollIcon("skull", "#c070ff"), title: `Варп-Нестабильность — ${esc(actor.name)}`,
      outcome: `<span class="roll-success">Пройдена автоматически — якорь-душа Инзорциста ${esc(anchor.name)} рядом (Инзорцизм).</span>`
    });
    await updateOrRelay(actor, reset);
    return;
  }
  await rollInstabilityTest(actor, { inVoid });
  await updateOrRelay(actor, reset);
}

/**
 * Сам тест Варп-Нестабильности (W+0, Пустота Парии — штраф): провал — Energy-урон
 * без поглощения, Раны ниже 0 — изгнание. Без отметок Хода: зовут и конец Хода
 * (выше), и Энунция («сразу после получения урона — тест на Нестабильность»).
 */
/** Источники рядом с демоном для Иконы Хаоса: [{ actor, distance }] (сам — 0 м). */
function iconSourcesAround(actor) {
  const out = [{ actor, distance: 0 }];
  const scene = globalThis.canvas?.scene;
  const mine = actor?.getActiveTokens?.(false, true)?.[0];
  if (scene && mine) for (const t of scene.tokens ?? []) {
    if (t.actor && t !== mine && t.actor !== actor) out.push({ actor: t.actor, distance: tokenDocDistance(mine, t, scene.grid) });
  }
  return out;
}

export async function rollInstabilityTest(actor, { inVoid = inPariahVoid(actor) } = {}) {
  const wp = Number(actor.system?.characteristics?.wp?.total) || 0;
  // Пустота Парии: штраф в W Парии (сильнейшей, если их несколько).
  const voidPenalty = inVoid ? voidInstabilityPenalty(pariahWpsAround(actor)) : 0;
  // Икона Хаоса в руке в 30 м (rules/chaos-icon.mjs): +30.
  const icon = chaosIconInstabilityBonus(iconSourcesAround(actor));
  const eff = wp + voidPenalty + icon.bonus;
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = testOutcome(roll.total, eff);
  let detail = `<span class="roll-success">Успех — Варп держит</span>`;
  let loss = null;
  if (!success) {
    const dmg = await new Roll(instabilityDamageFormula(Math.abs(Number(deg) || 0))).evaluate();
    loss = await applyWoundLoss(actor, dmg.total);
    detail = `<span class="roll-failure">Провал (${Math.abs(Number(deg) || 0)}) — ${dmg.total} непоглощаемого Energy-урона (Раны ${loss.currentWounds}→${loss.newWounds})</span>`;
  }
  await postTestCard(actor, {
    icon: rollIcon("skull", "#c070ff"), title: `Варп-Нестабильность — ${esc(actor.name)}`,
    threshold: (voidPenalty || icon.bonus)
      ? `W${voidPenalty + icon.bonus >= 0 ? "+" : ""}${voidPenalty + icon.bonus} — ${[voidPenalty ? `🕳 Пустота Парии ${voidPenalty}` : "", icon.bonus ? `Икона Хаоса (${esc(icon.holder?.name ?? "")}) +${icon.bonus}` : ""].filter(Boolean).join(", ")} (<b>${eff}</b>): <b>${roll.total}</b>`
      : `W+0 (<b>${wp}</b>): <b>${roll.total}</b>`,
    outcome: detail
  }, { rolls: [roll] });
  if (loss && shouldBanish(loss)) await banishToWarp(actor, loss);
  return { success, loss };
}
