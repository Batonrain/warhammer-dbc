// module/combat/glimmerstone.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Проблескамень (core стр. 261) — кнопка предмета и гейт манифестации.
//  Правила — rules/glimmerstone.mjs; снятие штрафа PR — rules/psyker-talents.mjs
//  ::manifestPrCeiling, Феномены — sheets/tabs/psychic.mjs.
//  Разряд: полудействие, камень расходуется (−1 шт.), 1d5 Ходов, зона Дыма 3 м
//  вокруг псайкера (ставит ГМ — regions/difficult-terrain.mjs::createSmokeZone).
//  Рассеялось от проваленного W+0 — зону убирает ГМ по сокету glimmerCloudClear.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { spendActionPoints, isEncounterActive } from "./action-economy.mjs";
import { glimmerMark, glimmerActive, GLIMMER_FLAG, GLIMMER_RADIUS, GLIMMER_DURATION } from "../rules/glimmerstone.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
const zoneName = actor => `Проблескамень — ${actor.name}`.slice(0, 80);
const nowCtx = () => ({ combatId: isEncounterActive() ? game.combat.id : null, round: game.combat?.round ?? 0, worldTime: game.time?.worldTime ?? 0 });

/** Псайкер в облаке Проблескамня. */
export function glimmerOn(actor) {
  return glimmerActive(actor?.flags?.[NS]?.[GLIMMER_FLAG], nowCtx());
}

/** Убрать облако: метку и зону на карте (ГМ). */
async function clearCloud(actor) {
  if (actor.getFlag?.(NS, GLIMMER_FLAG)) await actor.unsetFlag(NS, GLIMMER_FLAG);
  const payload = { sceneId: canvas?.scene?.id, name: zoneName(actor) };
  if (game.user.isGM) await clearGlimmerZone(payload);
  else if (game.users?.activeGM) sendToGM("glimmerCloudClear", payload);
}

/** ГМ: удалить зону облака по имени (только «Проблескамень — …» с одним поведением Дыма). */
export async function clearGlimmerZone({ sceneId, name }) {
  if (!game.user?.isGM || !String(name ?? "").startsWith("Проблескамень — ")) return 0;
  const scene = game.scenes?.get(sceneId);
  const ids = [...(scene?.regions ?? [])].filter(r => r.name === name
    && [...r.behaviors].every(b => b.type === "difficultTerrain" && b.system?.smoke)).map(r => r.id);
  if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  return ids.length;
}

/**
 * Перед манифестацией: псайкер в облаке — тест W+0, Провал рассеивает облако.
 * @returns {Promise<{on:boolean, line:string}>}
 */
export async function glimmerGate(actor) {
  if (!glimmerOn(actor)) {
    // Облако осело по сроку — убрать и зону с карты (при первой манифестации после срока).
    if (actor?.getFlag?.(NS, GLIMMER_FLAG)) await clearCloud(actor);
    return { on: false, line: "" };
  }
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const t = await rollConditionCharTest(actor, "wp", 0);
  if (t.success) return { on: true, line: `<div class="roll-threshold" style="font-size:0.85em;">Облако Проблескамня: W+0 (${t.eff}) — ${t.rv}, облако держится; штрафы поддержания к PR и Феноменам не действуют.</div>` };
  await clearCloud(actor);
  return { on: false, line: `<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Облако Проблескамня: W+0 (${t.eff}) — ${t.rv}, провал — облако рассеивается.</div>` };
}

/** Кнопка: разрядить Проблескамень (полудействие) — облако 3 м на 1d5 Ходов. */
export async function useGlimmerstone(item) {
  const actor = item?.actor;
  if (!actor) return null;
  if (!actor.system?.isPsyker && !(Number(actor.system?.psyker?.rating) > 0)) return ui.notifications.warn(`${actor.name}: разряд через Проблескамень пропускает только псайкер.`);
  if (!await spendActionPoints(actor, 1, { physical: false })) return null;
  const roll = await new Roll(GLIMMER_DURATION).evaluate();
  await actor.setFlag(NS, GLIMMER_FLAG, glimmerMark(roll.total, nowCtx()));
  const token = actor.getActiveTokens?.()?.[0];
  if (token && canvas?.ready) {
    const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
    const { createSmokeZone } = await import("../regions/difficult-terrain.mjs");
    const shape = { ...blastCircleShape(GLIMMER_RADIUS, pxPerMeter()), x: token.center.x, y: token.center.y };
    await createSmokeZone(shape, zoneName(actor), { sceneId: canvas.scene.id });
  }
  const qty = Number(item.system?.quantity) || 1;
  if (qty > 1) await item.update({ "system.quantity": qty - 1 });
  else await item.delete();
  await ChatMessage.create(rollModeData({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("warp", "#c0c0c0")} Проблескамень</div>
      <div class="roll-threshold">${esc(actor.name)} пропускает разряд через камень (полудействие): облако серой пыли 3 м, блокирует обзор, оседает через <b>${roll.total}</b> Ход(ов) (зону с карты убирает МИ, или она уйдёт сама при следующей манифестации после срока).
      В облаке манифестации идут без штрафов поддержания к PR и Феноменам, но перед каждой — тест W+0, провал рассеивает облако.</div></div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }));
  return true;
}
