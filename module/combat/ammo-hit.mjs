// module/combat/ammo-hit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Боеприпасы с эффектом на цель при попадании — обвязка rules/ammo-hit.mjs.
//  Зовётся из combat/damage.mjs::applyDamageToActor (клиент, который пишет
//  урон цели, — у него и право писать ей метки). Возвращает строки карточки.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import {
  ammoHitKind, roundsMark, derevenantAffects, bleederBleeds, staggererMod, isBiological,
  NO_HEAL_FLAG, WITCHBANE_FLAG, QUAKE_RADIUS, QUAKE_MOD
} from "../rules/ammo-hit.mjs";

const NS = "warhammer-dbc";
const note = html => `<div class="dmg-tb-note">${html}</div>`;
const nowCtx = () => ({ combatId: game.combat?.started ? game.combat.id : null, round: game.combat?.round ?? 0, worldTime: game.time?.worldTime ?? 0 });
const hasTrait = (actor, name) => [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, name));

/** Тест Характеристики и Повален при провале (через единую точку Состояний). */
async function knockTest(actor, char, mod, label) {
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
  const t = await rollConditionCharTest(actor, char, mod);
  let fell = false, foreign = false;
  if (!t.success && !actor.system?.conditions?.prone) {
    const f = conditionApplyFields("prone", null, actor);
    // Чужой токен без прав (урон применяет игрок) — Повален ставит Мастер.
    if (Object.keys(f).length && !game.user?.isGM && actor.isOwner === false) foreign = true;
    else if (Object.keys(f).length) { await actor.update(f); fell = true; }
  }
  return { t, line: `${esc(actor.name)}: ${label} (${t.eff}) — ${t.rv}, ${t.success ? "устоял" : fell ? "<b>сбит с ног</b>" : foreign ? "<b>сбит с ног</b> (Повален отметит Мастер)" : "провал (уже лежит или иммунен)"}` };
}

/** Гроза Ведьм: развеять одну поддерживаемую силу (выбор — окно, одна — сама). */
async function dispelOne(actor) {
  const powers = [...(actor.items ?? [])].filter(i => i.type === "psychicPower" && i.system?.isSustained);
  if (!powers.length) return "";
  let power = powers[0];
  if (powers.length > 1) {
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title: `Гроза Ведьм — ${actor.name}` },
      content: `<p>Какую поддерживаемую психосилу развеять?</p><select name="p">${powers.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>`,
      ok: { label: "Развеять", callback: (_e, btn) => btn.form.elements.p.value }, rejectClose: false
    });
    power = powers.find(p => p.id === id) ?? powers[0];
  }
  const { sustainOffPatch } = await import("./psychic-sustain.mjs");
  const { syncItemEffectsDisabled } = await import("../apps/effects.mjs");
  await power.update(sustainOffPatch(power));
  await syncItemEffectsDisabled(power);
  return esc(power.name);
}

/**
 * Эффекты боеприпаса на цель.
 * @param {Actor} target
 * @param {Item|null} ammo  заряженный боеприпас оружия
 * @param {{netDamage:number}} hit
 * @returns {Promise<string[]>}
 */
export async function ammoHitNotes(target, ammo, { netDamage = 0 } = {}) {
  const kind = ammoHitKind(ammo);
  if (!kind || !target) return [];
  const name = esc(ammo.name);
  const out = [];
  if (kind === "derevenant" && netDamage > 0 && derevenantAffects(target)) {
    await target.setFlag(NS, NO_HEAL_FLAG, roundsMark(2, nowCtx()));
    out.push(note(`${rollIcon("ban", "#e0c070")}${name}: 2 Раунда ${esc(target.name)} не восстанавливает Раны никаким способом (и тратой Очков).`));
  }
  if (kind === "witchbane" && netDamage > 0) {
    const parts = [];
    // Развеять силу и mPR −1 — только псайкеру; тест Нестабильности — любому с Трейтом (демону-непсайкеру тоже).
    if (target.system?.isPsyker || Number(target.system?.psyker?.rating) > 0) {
      const r = await new Roll("1d10").evaluate();
      await target.setFlag(NS, WITCHBANE_FLAG, roundsMark(r.total, nowCtx()));
      const dispelled = await dispelOne(target);
      parts.push(`mPR −1 на ${r.total} Ход(ов)`, dispelled ? `развеяна «${dispelled}»` : "поддерживаемых сил нет");
    }
    if (hasTrait(target, "Warp Instability")) {
      const { rollInstabilityTest } = await import("./warp-instability.mjs");
      await rollInstabilityTest(target);
      parts.push("тест Нестабильности — отдельной карточкой");
    }
    if (parts.length) out.push(note(`${rollIcon("warp", "#c070ff")}${name}: ${parts.join("; ")}.`));
  }
  if (kind === "bleeder" && netDamage > 0 && isBiological(target, hasTrait(target, "Machine"))) {
    const r = await new Roll("1d10").evaluate();
    if (bleederBleeds(r.total, netDamage)) {
      const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
      const { conditionLevelField } = await import("../constants/conditions.mjs");
      const lf = conditionLevelField("bleeding");
      const cur = lf ? (Number(target.system?.conditions?.[lf]) || 0) : 0;
      const f = conditionApplyFields("bleeding", lf ? Math.max(1, cur) : null, target);
      if (Object.keys(f).length) await target.update(f);
      out.push(note(`${rollIcon("blood", "#ff6b6b")}${name}: 1d10 = ${r.total} ≤ ${netDamage} — <b>Кровотечение</b>${Object.keys(f).length ? "" : " (иммунитет)"}.`));
    } else out.push(note(`${rollIcon("blood", "#8a8a8a")}${name}: 1d10 = ${r.total} > ${netDamage} — без Кровотечения.`));
  }
  if (kind === "staggerer" && target.type !== "vehicle") {
    const { sizeOf } = await import("../rules/predicates.mjs");
    const mod = staggererMod(sizeOf(target));
    const k = await knockTest(target, "s", mod, `S+${mod}`);
    out.push(note(`${rollIcon("burst", "#ffb84d")}${name}: ${k.line}.`));
  }
  if (kind === "quake") {
    const { tokenDocEdgeDistance } = await import("../rules/token-distance.mjs");
    const scene = canvas?.scene;
    const center = target.getActiveTokens?.(false, true)?.[0];
    // «Стоящие на земле… в т.ч. сама цель»: летящая цель (высота > 0) не валится.
    const victims = (Number(center?.elevation) || 0) > 0 ? [] : [target];
    if (scene && center) for (const t of scene.tokens ?? []) {
      if (!t.actor || t === center || t.actor === target || victims.includes(t.actor)) continue;
      if ((Number(t.elevation) || 0) > 0) continue; // на земле
      if (tokenDocEdgeDistance(center, t, scene.grid) <= QUAKE_RADIUS) victims.push(t.actor);
    }
    const lines = [];
    for (const v of victims) {
      if (v.type === "vehicle") continue;
      lines.push((await knockTest(v, "ag", QUAKE_MOD, `A${QUAKE_MOD}`)).line);
    }
    out.push(note(`${rollIcon("burst", "#c0a060")}${name}: все на земле в ${QUAKE_RADIUS} м — ${lines.join("; ") || "никого на земле"}.`));
  }
  return out;
}
