// module/apps/hell-bottle.mjs — «Ад в Бутылке» (core стр. 398): встречный тест и заключение. Правила — rules/hell-bottle.mjs.
import { esc } from "../helpers/utils.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { delayedSummonEntry, delayedSummonsOf, DELAYED_SUMMONS_FLAG } from "../rules/delayed-summon.mjs";
import { BOTTLE_GRUDGE_FLAG, BOTTLE_YEAR, bottleGrudgesOf } from "../rules/hell-bottle.mjs";

const NS = "warhammer-dbc";
const newId = () => globalThis.foundry?.utils?.randomID?.() ?? Math.random().toString(36).slice(2, 12);

/** Встречный тест демона W+0. */
export async function rollBottleContest(demon, mine, allRolls = []) {
  const threshold = Number(demon?.system?.characteristics?.wp?.total) || 0;
  const roll = await new Roll("1d100").evaluate();
  allRolls.push(roll);
  const theirs = { ...testOutcome(roll.total, threshold), threshold };
  const win = resolveOpposed(mine, theirs).winner === "mine";
  return { win, line: `<div class="roll-threshold">${esc(demon.name)}: W+0 — <b>${roll.total}</b> против <b>${threshold}</b> (${theirs.success ? "Успех" : "Провал"} ${theirs.deg}) — ${win ? "заключён" : "устоял"}.</div>` };
}

/** Мировой актор демона (у несвязанного токена — его исходный лист). */
const baseActorOf = demon => (demon?.isToken ? game.actors?.get?.(demon.token?.actorId ?? demon.id) : null) ?? demon;

/** Заключить демона: токен уходит со сцены, запись — в копилку Ритуалиста, обида — на всех участников. */
export async function bottleDemon(actor, demon, { successes = 1, ritualName = "", participants = [] } = {}) {
  const { writeToTarget } = await import("../combat/gm-relay.mjs");
  if (!await writeToTarget(demon, { kind: "bottleIn" }, actor)) return "";
  const now = Number(game.time?.worldTime) || 0;
  const entry = { ...delayedSummonEntry({ id: newId(), demonName: demon.name, successes, ritualName, until: now + successes * BOTTLE_YEAR, kind: "bottle" }),
    demonUuid: baseActorOf(demon)?.uuid ?? "" };
  await actor.setFlag(NS, DELAYED_SUMMONS_FLAG, [...delayedSummonsOf(actor), entry]);
  for (const p of participants) if (p) await writeToTarget(p, { kind: "bottleGrudge", demonName: demon.name }, actor);
  return `<div class="roll-threshold" style="font-size:0.85em;">Демон в сосуде: <b>${esc(demon.name)}</b>, срок — ${successes} г. (Успехи). Все участники: −30 к будущим призывам этого демона.
    <button type="button" class="wh-delayed-summon-btn" data-actor-uuid="${esc(actor.uuid)}" data-entry-id="${esc(entry.id)}">🏺 Разбить сосуд: ${esc(demon.name)}</button></div>`;
}

/** ГМ: снять токен(ы) демона со сцены и остановить дестабилизацию. */
export async function performBottleIn(demon) {
  const tokens = demon.isToken ? [demon.token] : (demon.getActiveTokens?.(false, true) ?? []);
  const base = baseActorOf(demon);
  if (base?.getFlag?.(NS, "destabilize")) await base.unsetFlag(NS, "destabilize");
  for (const t of tokens) await t?.delete?.();
  return true;
}

/** ГМ/владелец: участник заключения получает обиду демона. */
export function performBottleGrudge(target, op) {
  const name = String(op?.demonName ?? "").slice(0, 200);
  const list = bottleGrudgesOf(target);
  return list.includes(name) ? null : target.setFlag(NS, BOTTLE_GRUDGE_FLAG, [...list, name]);
}
