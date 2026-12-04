// module/combat/blood-replacement.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Карточка Ранения Замены Крови (правила — rules/blood-replacement.mjs,
//  wdbc-1rno.15). Зовётся из combat/damage.mjs на непоглощённом I/R/X уроне:
//  текст субмутации, список задетых в 2 м (замер сам, края Баз — rules/
//  aoe-target.mjs), у Дыма — кнопка зоны Дыма на носителе.
//  Броски задетых (597-r6): Свет/Феромоны — кнопки свойства на каждого (тест
//  и иммунитеты — общая точка hooks.mjs::_applyWeaponPropEffect); Алкоголь,
//  Личинки, Кислота — одна кнопка «Броски задетых» (resolveBloodWoundRolls);
//  Магма/Варп — бросок шаблона сразу и кнопка урона на каждого задетого, у
//  Варпа ещё кнопка «−5 против психосил» (после урона).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import {
  bloodWoundFor, bloodWoundVictims, BLOOD_WOUND_RADIUS_M, BLOOD_SMOKE_RADIUS_M,
  BLOOD_PROP_HITS, BLOOD_VICTIM_TESTS, BLOOD_TEMPLATES, BLOOD_ALCOHOL_FLAG, BLOOD_ALCOHOL_SECONDS,
  BLOOD_WARP_HEX_FLAG, BLOOD_WARP_HEX_STEP, bloodHitLocation, bloodWarpHexCount, larvaeQualityAfter
} from "../rules/blood-replacement.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";

const NS = "warhammer-dbc";
const now = () => Number(game.time?.worldTime) || 0;

/** Кнопки свойства (Blinding/Hallucinogenic/Flame) на конкретного задетого. */
async function propButtons(key, rating, victims) {
  const { WEAPON_PROPERTIES } = await import("../constants/weapon-properties.mjs");
  const { buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  const def = WEAPON_PROPERTIES[key];
  if (!def) return "";
  return victims.map(a => `<div class="roll-threshold">${esc(a.name)}:</div>`
    + buildTargetEffectButtons([{ def, rating }], { hit: true, forceActor: a })).join("");
}

/** Шаблон Магмы/Варпа: бросок один на всех, кнопка урона на каждого задетого. */
async function templateHtml(carrier, sub, victims) {
  const t = BLOOD_TEMPLATES[sub];
  const roll = await new Roll(t.formula).evaluate();
  const { isPsykerActor } = await import("../rules/null-zones.mjs");
  const rows = [];
  for (const a of victims) {
    const loc = bloodHitLocation((await new Roll("1d100").evaluate()).total, HIT_LOCATIONS);
    rows.push(`<button class="wh-apply-dmg-btn" type="button"
        data-force-target="${esc(a.uuid)}" data-damage="${roll.total}" data-penetration="0"
        data-damage-type="${t.damageType}" data-damage-subtype="${t.damageSubtype}" data-hit-location="${loc}"
        data-warp-soak="${t.warpSoak ? 1 : 0}" data-flame="${t.flame ? 1 : 0}" data-blast="2"
        data-weapon-name="Замена Крови: ${t.label}" data-attacker="${esc(carrier.name)}" data-attacker-uuid="${esc(carrier.uuid)}">
        Урон ${roll.total} → ${esc(a.name)} (${loc})</button>`);
    if (sub === 8) rows.push(await propButtons("flame", isPsykerActor(a) ? "3d10" : "", [a]));
    if (sub === 9) rows.push(`<button class="wh-blood-warp-hex-btn" type="button" data-actor-uuid="${esc(a.uuid)}">${esc(a.name)} получил урон: ${BLOOD_WARP_HEX_STEP} против психосил</button>`);
  }
  return `<div class="roll-threshold">Шаблон ${t.label}: <b>${t.formula} = ${roll.total}</b>, Pen 0, Blast (2), Tainted — свойство учесть по тексту.</div>${rows.join("")}`;
}

export async function maybePostBloodWound(actor, { netDamage, damageType } = {}) {
  const wound = bloodWoundFor(actor, { netDamage, damageType });
  if (!wound) return null;
  const token = actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const doc = token?.document ?? token;
  const near = doc ? tokensWithinRadius(doc, BLOOD_WOUND_RADIUS_M) : [];
  const side = doc?.disposition;
  const victims = bloodWoundVictims(wound, near, t => t.disposition !== side);
  const who = wound.who === "all" ? [esc(actor.name), ...victims.map(t => esc(t.name))] : victims.map(t => esc(t.name));
  const list = wound.who
    ? `<div class="roll-threshold">${who.length ? `Задеты (${BLOOD_WOUND_RADIUS_M} м): ${who.join(", ")}` : `В ${BLOOD_WOUND_RADIUS_M} м никого нет.`}</div>`
    : "";
  const victimActors = (wound.who === "all" ? [actor, ...victims.map(t => t.actor)] : victims.map(t => t.actor)).filter(Boolean);
  let rollsHtml = "";
  if (victimActors.length && BLOOD_PROP_HITS[wound.sub]) {
    const p = BLOOD_PROP_HITS[wound.sub];
    rollsHtml = await propButtons(p.key, p.rating, victimActors);
  } else if (victimActors.length && BLOOD_TEMPLATES[wound.sub]) {
    rollsHtml = await templateHtml(actor, wound.sub, victimActors);
  } else if (victimActors.length && (BLOOD_VICTIM_TESTS[wound.sub] || wound.sub === 1)) {
    rollsHtml = `<button type="button" class="wh-blood-wound-roll-btn" data-carrier-uuid="${esc(actor.uuid)}" data-sub="${wound.sub}"
      data-victims="${esc(victimActors.map(a => a.uuid).join(","))}">${wound.sub === 1 ? "Облить спиртом задетых (1 Раунд)" : "Броски задетых"}</button>`;
  }
  const smokeBtn = wound.smoke && doc
    ? `<button type="button" class="wh-blood-smoke-btn" data-token-uuid="${esc(doc.uuid)}">🌫️ Поставить дым (Smoke ${BLOOD_SMOKE_RADIUS_M}) на ${esc(actor.name)}</button>`
    : "";
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🩸 ${esc(actor.name)} — Замена Крови: ${esc(wound.label)}</div>
      <div class="roll-threshold">${esc(wound.text)}</div>
      ${list}${rollsHtml}${smokeBtn}
    </div>`
  });
  return wound;
}

/**
 * Кнопка «Броски задетых» (Алкоголь, Личинки, Кислота). Пишет только тех, кого
 * нажавший может менять (ГМ — всех); остальных называет строкой.
 * @returns {Promise<string[]>} строки карточки
 */
export async function resolveBloodWoundRolls(carrierUuid, sub, victimUuids = []) {
  const carrier = await fromUuid(carrierUuid).catch(() => null);
  const n = Number(sub);
  const lines = [];
  const victims = [];
  for (const u of victimUuids) {
    const d = await fromUuid(u).catch(() => null);
    const a = d?.actor ?? d;
    if (a) victims.push(a);
  }
  if (n === 1) {
    const until = now() + BLOOD_ALCOHOL_SECONDS;
    for (const a of victims) {
      if (!a.isOwner) { lines.push(`«${esc(a.name)}» — отметит ГМ.`); continue; }
      await a.setFlag(NS, BLOOD_ALCOHOL_FLAG, until);
      lines.push(`«${esc(a.name)}» облит спиртом: тест против Загорания проваливается сам, Горение +1 кубик (1 Раунд).`);
    }
  } else if (BLOOD_VICTIM_TESTS[n]) {
    const t = BLOOD_VICTIM_TESTS[n];
    const { rollConditionCharTest } = await import("./condition-ticks.mjs");
    const { hasWeaponPropertyImmunity } = await import("./weapon-properties.mjs");
    const dmg = await import("./damage.mjs");
    const { hasRuleFlag } = await import("../rules/flags.mjs");
    for (const a of victims) {
      if (!a.isOwner) { lines.push(`«${esc(a.name)}» — бросит ГМ.`); continue; }
      const r = await rollConditionCharTest(a, t.char, t.mod);
      const head = `«${esc(a.name)}»: A${t.mod} (<b>${r.eff}</b>): <b>${r.rv}</b>`;
      if (r.success) { lines.push(`${head} — увернулся.`); continue; }
      if (hasWeaponPropertyImmunity(a, t.effect)) { lines.push(`${head} — провал, но иммунитет к ${t.effect === "crippling" ? "Crippling" : "Corrosive"}.`); continue; }
      const loc = bloodHitLocation((await new Roll("1d100").evaluate()).total, HIT_LOCATIONS);
      const armorKey = dmg.LOCATION_TO_ARMOR[loc] || "body";
      const note = t.effect === "crippling"
        ? await dmg._applyCrippling(a, armorKey, loc, "rending", t.rating)
        : await dmg._applyCorrosive(a, armorKey, loc, t.rating, { bodyImmune: hasRuleFlag(a, dmg.CORROSIVE_BODY_IMMUNITY) });
      lines.push(`${head} — провал (${loc}).${note}`);
    }
  }
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: carrier ?? undefined }),
    content: `<div class="wh-roll-result"><div class="roll-header">🩸 Замена Крови — задетые</div>${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}</div>`
  });
  return lines;
}

/** Кнопка Варпа: задетый получил урон — ещё −5 к тестам против психосил до конца боя. */
export async function markBloodWarpHex(actorUuid) {
  const d = await fromUuid(actorUuid).catch(() => null);
  const a = d?.actor ?? d;
  if (!a) return ui.notifications.warn("⚠️ Задетый не найден.");
  if (!a.isOwner) return ui.notifications.warn(`⚠️ Нет прав менять «${a.name}» — отметит ГМ.`);
  const next = bloodWarpHexCount(a) + 1;
  await a.setFlag(NS, BLOOD_WARP_HEX_FLAG, next);
  ui.notifications.info(`${a.name}: ${BLOOD_WARP_HEX_STEP * next} к тестам против психосил и выжигания души до конца боя.`);
  return next;
}

/**
 * Личинки: оружие, пробившее броню носителя, теряет ступень Качества (до
 * починки). Ниже Poor.Q — бесполезно: строкой в чат, Качество остаётся Poor.
 */
export async function larvaeCorrode(weaponUuid, carrier) {
  const weapon = await fromUuid(weaponUuid).catch(() => null);
  if (weapon?.type !== "weapon") return null;
  const was = weapon.system?.quality || "common";
  const next = larvaeQualityAfter(was);
  if (next && weapon.isOwner) await weapon.update({ "system.quality": next });
  const QL = { poor: "Poor", common: "Common", good: "Good", best: "Best" };
  const text = !next
    ? `«${esc(weapon.name)}» и так Poor.Q — личинки сделали его бесполезным до починки.`
    : weapon.isOwner
      ? `«${esc(weapon.name)}» покрыто коррозией: Качество ${QL[was] ?? was} → ${QL[next]} до починки.`
      : `«${esc(weapon.name)}»: Качество ${QL[was] ?? was} → ${QL[next]} до починки — снизит владелец или ГМ.`;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: carrier }),
    content: `<div class="wh-roll-result"><div class="roll-header">🩸 Замена Крови: Личинки</div><div class="roll-threshold">${text}</div></div>`
  });
  return next;
}

/** Конец боя: метки Варпа снимаются со всех участников. */
export async function clearBloodWarpHex(combat) {
  for (const c of combat?.combatants ?? []) {
    const a = c.actor;
    if (a?.isOwner && bloodWarpHexCount(a)) await a.unsetFlag(NS, BLOOD_WARP_HEX_FLAG);
  }
}

/** Кнопка «Поставить дым»: зона Дыма радиусом 4 м с центром на токене носителя. */
export async function placeBloodSmoke(tokenUuid) {
  const doc = await fromUuid(tokenUuid).catch(() => null);
  if (!doc || !canvas?.ready) return ui.notifications.warn("⚠️ Токен носителя не найден на сцене.");
  const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
  const { placeSmokeZone } = await import("../regions/difficult-terrain.mjs");
  const center = doc.object?.center ?? { x: doc.x, y: doc.y };
  const shape = { ...blastCircleShape(BLOOD_SMOKE_RADIUS_M, pxPerMeter()), x: center.x, y: center.y };
  return placeSmokeZone(shape, "Дым из раны");
}
