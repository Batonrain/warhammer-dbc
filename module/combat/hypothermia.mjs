// module/combat/hypothermia.mjs — Гипотермия (core стр. 353, раздел «Криомантия»).
// Книга: получает 1 Усталость; пока действует — S.b и A.b вдвое меньше (окр.▲), успешные тесты S и A
// перебрасываются, движение за Ход не больше 2×SPD. Выдаётся временной Чертой (rules/temp-grant.mjs).
// Все тесты Т от сил Криомантии — тесты против холода: иммунный к холоду проходит их сам.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { temperatureImmunity } from "./temperature-hazard.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { addFatigue } from "../sheets/tabs/conditions.mjs";

const NS = "warhammer-dbc";
export const HYPOTHERMIA_FLAG = "hypothermia";

const reroll = (id, char) => ({ id, kind: "reroll", rerollScope: "char", rerollChar: char, rerollMode: "keepWorst", label: "Гипотермия" });

/** Данные временной Черты. */
export function hypothermiaItemData({ rounds = 1, combat = null, now = 0, move = 0, secondsPerRound = 5 } = {}) {
  const n = Math.max(1, Number(rounds) || 1);
  const tempGrant = combat?.id
    ? { unit: "round", combatId: combat.id, expiresAtRound: (Number(combat.round) || 0) + n, expiresAtTurn: Number(combat.turn) || 0, label: "Гипотермия" }
    : { unit: "worldTime", expiresAt: (Number(now) || 0) + n * secondsPerRound, label: "Гипотермия" };
  const ch = (key, type, value) => ({ key, type, value, priority: 60, phase: "final" });
  return {
    name: "Hypothermia / Гипотермия", type: "trait", img: "icons/svg/frozen.svg",
    system: { benefit: "S.b и A.b вдвое меньше (окр. вверх), успешные тесты S и A перебрасываются, движение за Ход — не больше 2×SPD." },
    effects: [{ name: "Гипотермия", img: "icons/svg/frozen.svg", transfer: true, system: { changes: [
      ch("system.characteristics.s.bonus", "divideUp", 2), ch("system.characteristics.ag.bonus", "divideUp", 2),
      ...(move > 0 ? [ch("system.movement.charge", "downgrade", move), ch("system.movement.run", "downgrade", move)] : [])
    ] } }],
    flags: { [NS]: { [HYPOTHERMIA_FLAG]: true, tempGrant,
      mechanics: [{ id: "hypothermia", operator: "AND", entries: [reroll("hypoS", "s"), reroll("hypoA", "ag")] }] } }
  };
}

/** Наложить на Провалы Раундов (длительность — большая из двух). */
export async function applyHypothermia(actor, rounds) {
  const { SECONDS_PER_ROUND } = await import("../rules/condition-duration.mjs");
  const combat = globalThis.game?.combat?.started ? game.combat : null;
  const old = [...(actor.items ?? [])].filter(i => i.flags?.[NS]?.[HYPOTHERMIA_FLAG]);
  const data = hypothermiaItemData({ rounds, combat, now: game.time?.worldTime, move: Number(actor.system?.movement?.move) || 0, secondsPerRound: SECONDS_PER_ROUND });
  const prev = old[0]?.flags?.[NS]?.tempGrant, next = data.flags[NS].tempGrant;
  const stays = prev && prev.unit === next.unit && prev.combatId === next.combatId
    && (next.unit === "round" ? prev.expiresAtRound >= next.expiresAtRound : prev.expiresAt >= next.expiresAt);
  if (!stays) {
    if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
    await actor.createEmbeddedDocuments("Item", [data]);
  }
  await addFatigue(actor, 1, { external: true });
}

/** Тест против холода: T+mod, провал — Гипотермия на Провалы Раундов. */
export async function rollHypothermiaTest(actor, mod = 0, { source = "Криомантия" } = {}) {
  const immune = temperatureImmunity(actor, "cold");
  if (immune) {
    await postTestCard(actor, { title: `${esc(source)}: холод — ${esc(actor.name)}`, outcome: `<span class="roll-success">Тест пройден сам: ${esc(immune)}</span>` }, { sound: false });
    return true;
  }
  const t = await rollConditionCharTest(actor, "t", mod);
  const deg = testOutcome(t.rv, t.eff).deg;
  if (!t.success) await applyHypothermia(actor, deg);
  await postTestCard(actor, {
    title: `${esc(source)}: Гипотермия (T${mod >= 0 ? "+" : ""}${mod}) — ${esc(actor.name)}`,
    threshold: `порог <b>${t.eff}</b>, бросок <b>${t.rv}</b>`,
    outcome: t.success ? `<span class="roll-success">Выдержал холод</span>`
      : `<span class="roll-failure">Гипотермия на ${deg} Раунд(ов), +1 Усталость</span>`
  }, { rolls: [t.roll] });
  return t.success;
}
