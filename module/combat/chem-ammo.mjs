// module/combat/chem-ammo.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Фторированное и Химпак — обвязка Foundry. Правила — rules/chem-ammo.mjs.
//
//  • Фторированное: Перегрев (combat/overheats.mjs::resolveOverheat) и
//    Перезарядка (combat/reload.mjs::_reloadWeapon) — облако на операторе:
//    зона Дыма 2 м и кнопки Toxic (3) ему и всем в 2 м.
//  • Химпак: Клин полуразряженной батареей (combat/attack.mjs) — взрыв на
//    стрелке 2d10+3 E, Pen 2, Blast 3, Toxic (0): кнопки урона и Toxic всем в 3 м,
//    оружие «уничтожено» до ремонта; кнопка предмета «извлечь для броска» —
//    батарея из магазина становится гранатой с тем же профилем.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { bloodHitLocation } from "../rules/blood-replacement.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";
import { rollModeData } from "../helpers/test-card.mjs";
import {
  FLUOR_CLOUD, CHEMPACK_BLAST, isFluorinated, isChempack, loadedAmmoOf, chempackHalfSpent, chempackJamExplodes,
  fluorEffectProps, chempackEffectProps
} from "../rules/chem-ammo.mjs";

/** Акторы в радиусе от токена актора (сам — первым). */
function actorsAround(actor, radius) {
  const mine = actor?.getActiveTokens?.(false, true)?.[0];
  const scene = globalThis.canvas?.scene;
  const out = [actor];
  if (!mine || !scene) return out;
  for (const t of scene.tokens ?? []) {
    if (!t.actor || t === mine || t.actor === actor) continue;
    if (tokenDocDistance(mine, t, scene.grid) <= radius) out.push(t.actor);
  }
  return out;
}

async function smokeOn(actor, radius, name) {
  try {
    const tok = actor.getActiveTokens?.()[0];
    if (!tok || !globalThis.canvas?.ready) return false;
    const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
    const { createSmokeZone } = await import("../regions/difficult-terrain.mjs");
    const c = tok.center ?? { x: tok.x, y: tok.y };
    await createSmokeZone({ ...blastCircleShape(radius, pxPerMeter()), x: c.x, y: c.y }, name);
    return true;
  } catch (e) { console.warn("Warhammer DBC | облако:", e); return false; }
}

async function effectButtons(props, recipient) {
  const { resolveWeaponPropsList, buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  return buildTargetEffectButtons(resolveWeaponPropsList(props), { hit: true, forceActor: recipient });
}

/** Фторированное: облако на операторе (Перегрев/Перезарядка). why — «Перегрев» | «Перезарядка». */
export async function fluorinatedCloud(actor, weapon, why, ammo = loadedAmmoOf(weapon)) {
  if (!actor || !isFluorinated(ammo)) return false;
  const smoke = await smokeOn(actor, FLUOR_CLOUD.smoke, `Фторированное: ${actor.name}`.slice(0, 80));
  const blocks = [];
  for (const r of actorsAround(actor, FLUOR_CLOUD.blast)) {
    const fx = await effectButtons(fluorEffectProps(), r);
    if (fx) blocks.push(`<div class="roll-threshold">${esc(r.name)}:</div>${fx}`);
  }
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="wh-roll-result">
    <div class="roll-header">☣️ Фторированное — ${esc(why)} ${esc(weapon?.name ?? "")}</div>
    <div class="roll-threshold">Облако ядовитого газа на ${esc(actor.name)} (Газ, Контакт): Blast (${FLUOR_CLOUD.blast}), Smoke (${FLUOR_CLOUD.smoke}), Toxic (${FLUOR_CLOUD.toxic})${smoke ? " — дым на карте" : ""}. Попадание газом — всем в ${FLUOR_CLOUD.blast} м, включая оператора.</div>
    ${blocks.length ? `<div class="roll-apply-dmg-section">${blocks.join("")}</div>` : ""}</div>` });
  return true;
}

/** Химпак: взрыв при Клине полуразряженной батареей — карточка, оружие бесполезно до ремонта. */
export async function chempackJamBlast(actor, weapon, { known = false } = {}) {
  if (!actor || !(known || chempackJamExplodes(weapon))) return false;
  await weapon.update({ "system.destroyed": true, "system.magazineCur": 0, "system.loadedAmmoId": "" });
  const rolls = [];
  const blocks = [];
  for (const r of actorsAround(actor, CHEMPACK_BLAST.blast)) {
    const roll = await new Roll(CHEMPACK_BLAST.damage).evaluate();
    rolls.push(roll);
    const loc = bloodHitLocation((await new Roll("1d100").evaluate()).total, HIT_LOCATIONS);
    const btn = `<button class="wh-apply-dmg-btn" type="button" data-force-target="${esc(r.uuid)}"
      data-damage="${roll.total}" data-penetration="${CHEMPACK_BLAST.penetration}" data-damage-type="${CHEMPACK_BLAST.damageType}"
      data-damage-subtype="" data-hit-location="${loc}" data-weapon-name="Взрыв Химпака" data-attacker="${esc(actor.name)}" data-attacker-uuid="${esc(actor.uuid)}">
      Урон ${roll.total} → ${esc(r.name)} (${loc})</button>`;
    const fx = await effectButtons(chempackEffectProps(), r);
    blocks.push(`<div class="roll-threshold">${esc(r.name)}:</div>${btn}${fx}`);
  }
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls, content: `<div class="wh-roll-result">
    <div class="roll-header">💥 Химпак взрывается — ${esc(weapon.name)}</div>
    <div class="roll-threshold">Клин с полуразряженной батареей: ${CHEMPACK_BLAST.damage} E, Pen ${CHEMPACK_BLAST.penetration}, Blast (${CHEMPACK_BLAST.blast}), Toxic (${CHEMPACK_BLAST.toxic}) — всем в ${CHEMPACK_BLAST.blast} м от стрелка. ${esc(weapon.name)} бесполезно, пока его не починят сменой работы (без теста; снимите «Уничтожено»).</div>
    <div class="roll-apply-dmg-section">${blocks.join("")}</div></div>` }));
  return true;
}

/** Кнопка Химпака: извлечь полуразряженную батарею из оружия и сделать из неё гранату для броска. */
export async function ejectChempack(item) {
  const actor = item?.actor;
  if (!actor) return "Химпак должен быть у персонажа.";
  const weapons = [...actor.items].filter(w => w.type === "weapon" && w.system?.loadedAmmoId === item.id
    && chempackHalfSpent(w.system?.magazineCur, w.system?.magazineMax));
  if (!weapons.length) return "Метнуть можно только Химпак, заряженный в оружие и разряженный хотя бы на 50% (в магазине не больше половины).";
  const w = weapons[0];
  const frag = await fromUuid("Compendium.warhammer-dbc.weapons.Item.vmWiEiuIfIRfNkWW").catch(() => null);
  if (!frag) return "Не найден образец гранаты в компендиуме оружия.";
  const data = frag.toObject();
  delete data._id;
  data.name = "Химпак (бросок)";
  Object.assign(data.system, {
    damage: CHEMPACK_BLAST.damage, damageType: CHEMPACK_BLAST.damageType, damageSubtype: "", penetration: CHEMPACK_BLAST.penetration,
    weaponProps: [{ key: "blast", rating: CHEMPACK_BLAST.blast }, { key: "toxic", rating: CHEMPACK_BLAST.toxic }],
    quantity: 1, availability: -2
  });
  await w.update({ "system.magazineCur": 0, "system.loadedAmmoId": "" });
  await actor.createEmbeddedDocuments("Item", [data]);
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="wh-roll-result"><div class="roll-header">☣️ Химпак</div>
    <div class="roll-threshold">${esc(actor.name)} извлекает полуразряженный Химпак из ${esc(w.name)} — на вкладке Бой граната «Химпак (бросок)»: ${CHEMPACK_BLAST.damage} E, Pen ${CHEMPACK_BLAST.penetration}, Blast (${CHEMPACK_BLAST.blast}), Toxic (${CHEMPACK_BLAST.toxic}). Магазин оружия пуст.</div></div>` });
  return null;
}

export { isChempack };
